/**
 * The knob of Apple's switches and sliders: white at rest; held or on its way (`data-dragging` on its parent) it grows
 * into a drop of clear glass that shows the groove under it larger, and bent at its rim. WebKit can't bend what lies
 * behind an element, and here that is only the groove: so the drop holds copies of it (`groove`), which stay in place
 * while the drop moves. Only transforms change from frame to frame.
 */
export default function AppleKnob({ groove }: { groove: React.ReactNode }) {
  return (
    <span className="ak">
      <span className="ak-drop">
        <span className="ak-see">{groove}</span>
        <span className="ak-bend">
          <span>{groove}</span>
        </span>
      </span>
      <span className="ak-rim" />
      <span className="ak-white" />
    </span>
  );
}
