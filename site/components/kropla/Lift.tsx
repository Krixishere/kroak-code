import Kropla from "./Kropla";

/** The glass the chosen link of a row lifts into while it is held (`useKroplaMark` moves it). Last in the row. */
export default function Lift({ ref }: { ref: React.Ref<HTMLSpanElement> }) {
  return (
    <span ref={ref} className="kp-lift" aria-hidden="true">
      <Kropla rim={9} bend={20} blur={0.35} prism={0.2} />
    </span>
  );
}
