import { lazy, Suspense, type ComponentType } from "react";

/** A part of the page that is read from the disk only once somebody opens it, so that the app starts with less. */
export function later<P extends object>(get: () => Promise<{ default: ComponentType<P> }>) {
  const Part = lazy(get) as unknown as ComponentType<P>;
  return function Later(props: P) {
    return (
      <Suspense>
        <Part {...props} />
      </Suspense>
    );
  };
}
