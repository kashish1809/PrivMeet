/**
 * Web Audio graph for the recorder:
 *
 *   mic ──► micAnalyser (level meter, before mute)
 *     └──► highpass 90 Hz ──► lowpass 7.5 kHz ──► gate ──► micGain (0 when muted) ──┐
 *                                    └──► gateAnalyser (drives the gate)              │
 *                                                                                     ├──► destination ──► MediaRecorder
 *   shared tab / system audio ───────────────────────────────────────────────────────┤
 *                                                                                     └──► mixAnalyser (waveform)
 *
 * The destination's stream never changes, so the mic device can be swapped and sharing
 * started or stopped in the middle of a recording without restarting MediaRecorder.
 */
export function createMixer() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  // "playback" lets low-end machines use a bigger buffer: the recorder never plays sound,
  // so latency does not matter and fewer audio wake-ups means less CPU.
  const ctx = new Ctx({ latencyHint: "playback" });
  const destination = ctx.createMediaStreamDestination();

  const micGain = ctx.createGain();
  const micAnalyser = ctx.createAnalyser();
  micAnalyser.fftSize = 512;
  const mixAnalyser = ctx.createAnalyser();
  mixAnalyser.fftSize = 2048;

  micGain.connect(destination);
  micGain.connect(mixAnalyser);

  // Simple noise reduction for the microphone. The filters cut hum and rumble below speech
  // and hiss above it (Whisper reads up to 8 kHz). The gate turns the mic down to 10 % while
  // nobody speaks, so the steady room noise between sentences, where Whisper tends to
  // invent words, is not recorded at full level. Browsers' own noiseSuppression is often a
  // no-op (WebKitGTK), so this does not rely on it.
  const highpass = ctx.createBiquadFilter();
  highpass.type = "highpass";
  highpass.frequency.value = 90;
  const lowpass = ctx.createBiquadFilter();
  lowpass.type = "lowpass";
  lowpass.frequency.value = 7500;
  const gate = ctx.createGain();
  const gateAnalyser = ctx.createAnalyser();
  gateAnalyser.fftSize = 1024;
  highpass.connect(lowpass);
  lowpass.connect(gate);
  lowpass.connect(gateAnalyser);
  gate.connect(micGain);

  let micSource = null;
  let shareSource = null;
  let reduceNoise = true;
  const GATE_CLOSED = 0.1; // not 0: a quiet word under the threshold stays audible
  let floor = 0.01; // the room's noise level (RMS), learned while recording
  let open = true;
  let holdUntil = 0;
  const buf = new Float32Array(gateAnalyser.fftSize);
  // 20 checks a second on the main thread: cheap, and no AudioWorklet file to serve.
  const gateTimer = setInterval(() => {
    if (!micSource || !reduceNoise || ctx.state !== "running") return;
    gateAnalyser.getFloatTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i += 1) sum += buf[i] * buf[i];
    const rms = Math.sqrt(sum / buf.length);
    // The floor follows quiet stretches quickly and loud ones very slowly, so speech does
    // not raise it but a fan switched on does, within a few seconds.
    floor = rms < floor ? floor * 0.7 + rms * 0.3 : floor * 0.995 + rms * 0.005;
    floor = Math.min(Math.max(floor, 0.0005), 0.05);
    const speaking = rms > Math.max(floor * 3, 0.004);
    const now = ctx.currentTime;
    if (speaking) holdUntil = now + 0.35; // keep the ends of words
    const want = speaking || now < holdUntil;
    if (want !== open) {
      open = want;
      // fast open (10 ms) so first syllables survive, slow close (120 ms) so it never clicks
      gate.gain.setTargetAtTime(open ? 1 : GATE_CLOSED, now, open ? 0.01 : 0.12);
    }
  }, 50);

  return {
    ctx,
    stream: destination.stream,
    micAnalyser,
    mixAnalyser,

    /** Plug in a new microphone stream (or null to unplug). */
    setMic(stream) {
      micSource?.disconnect();
      micSource = null;
      if (!stream) return;
      micSource = ctx.createMediaStreamSource(stream);
      micSource.connect(micAnalyser);
      micSource.connect(highpass);
    },

    /** Plug in the audio of a getDisplayMedia stream, if it has any. Returns true when it did. */
    setShare(stream) {
      shareSource?.disconnect();
      shareSource = null;
      const tracks = stream?.getAudioTracks() || [];
      if (!tracks.length) return false;
      shareSource = ctx.createMediaStreamSource(new MediaStream(tracks));
      shareSource.connect(destination);
      shareSource.connect(mixAnalyser);
      return true;
    },

    /** Turn the filters and the gate on or off (More -> Reduce background noise). */
    setNoiseReduction(on) {
      reduceNoise = on;
      highpass.frequency.value = on ? 90 : 10;
      lowpass.frequency.value = on ? 7500 : 20000;
      open = true;
      gate.gain.setTargetAtTime(1, ctx.currentTime, 0.01);
    },

    setMuted(muted) {
      // A short ramp avoids the click a hard 1 -> 0 jump makes in the recording.
      micGain.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.01);
    },

    /**
     * Browsers start an AudioContext suspended until a click; every control calls this.
     * Resolves to true when the graph runs. Never hangs: a webview with no audio output
     * (WebKitGTK without GStreamer's sinks) leaves resume() pending forever, so give up
     * after `ms` and report false.
     */
    resume(ms = 1500) {
      if (ctx.state === "running") return Promise.resolve(true);
      if (ctx.state === "closed") return Promise.resolve(false);
      const tried = ctx.resume().catch(() => {});
      const late = new Promise((r) => setTimeout(r, ms));
      return Promise.race([tried, late]).then(() => ctx.state === "running");
    },

    get running() {
      return ctx.state === "running";
    },

    close() {
      clearInterval(gateTimer);
      micSource?.disconnect();
      shareSource?.disconnect();
      ctx.close().catch(() => {});
    },
  };
}

/** 0..1 loudness of whatever feeds `analyser`, from its time-domain samples (RMS, scaled). */
export function level(analyser, buffer) {
  analyser.getByteTimeDomainData(buffer);
  let sum = 0;
  for (let i = 0; i < buffer.length; i += 1) {
    const v = (buffer[i] - 128) / 128;
    sum += v * v;
  }
  return Math.min(1, Math.sqrt(sum / buffer.length) * 4);
}
