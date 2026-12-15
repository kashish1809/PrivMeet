// The 404 page's little scene: pixel stars twinkle behind the lost bubble, and a click on the
// bubble makes it jump, spin and flash a "!" (CSS in css/site.css, .lost-*).
(function () {
  var scene = document.querySelector(".lost");
  var buddy = document.querySelector(".lost-buddy");
  if (!scene || !buddy) return;
  var seed = 42;
  for (var i = 0; i < 40; i++) {
    seed = (seed * 16807) % 2147483647; var x = seed % 1000 / 10;
    seed = (seed * 16807) % 2147483647; var y = seed % 1000 / 10;
    var st = document.createElement("i");
    st.className = "lost-star"; st.setAttribute("aria-hidden", "true");
    st.style.left = x + "%"; st.style.top = y * 0.8 + "%";
    st.style.animationDelay = (seed % 3000) + "ms";
    if (seed % 4 === 0) st.style.width = st.style.height = "4px";
    scene.appendChild(st);
  }
  buddy.addEventListener("click", function () {
    var holder = buddy.parentElement;
    holder.classList.remove("surprised"); void holder.offsetWidth; // restart the animation
    holder.classList.add("surprised");
  });
  buddy.addEventListener("animationend", function (e) {
    if (e.animationName === "lost-jump") buddy.parentElement.classList.remove("surprised");
  });
})();
