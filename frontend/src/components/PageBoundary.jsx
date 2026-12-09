// The error boundary around each meeting page, so a render error shows a message, not a blank app.

import { Component } from "react";
import { RotateCcw, TriangleAlert } from "lucide-react";

import { Button, Card, EmptyState } from "../ui";

/**
 * Catches an error thrown while a page renders, so one bad row shows a message instead of
 * blanking the whole app. React only supports this as a class. Give it a `key` that changes
 * with the page's subject (a meeting id), so moving on clears the error.
 */
export default class PageBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <Card className="mx-auto max-w-3xl" role="alert">
        <EmptyState
          icon={TriangleAlert}
          title="This page ran into a problem"
          action={
            <Button icon={RotateCcw} onClick={() => window.location.reload()}>
              Reload
            </Button>
          }
        >
          Your meetings are safe. Reload the page to try again. ({String(this.state.error?.message || this.state.error)})
        </EmptyState>
      </Card>
    );
  }
}
