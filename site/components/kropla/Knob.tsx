"use client";

import { useEffect, useState } from "react";
import Kropla from "./Kropla";

/** The glass stays until the white has filled it (app/kropla.css), in ms. */
const KNOB_OUT = 420;

/** What you hold of a slider or a switch. White at rest; held, the white drains away and a larger drop of glass is
 *  left, which bends the groove under it. Its parent says when (`data-dragging`) and where. */
export default function Knob({ held }: { held: boolean }) {
  const [glass, setGlass] = useState(held);
  if (held && !glass) setGlass(true);
  useEffect(() => {
    if (held || !glass) return;
    const late = setTimeout(() => setGlass(false), KNOB_OUT);
    return () => clearTimeout(late);
  }, [held, glass]);
  return <span className="kp-knob">{glass && <Kropla rim={6} bend={13} blur={0.25} prism={0.22} />}</span>;
}
