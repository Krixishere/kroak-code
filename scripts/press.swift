// Presses the mouse of a Mac for scripts/look.sh: at x y, slowly over to x2, and lets go after so many seconds.
import CoreGraphics
import Foundation
let n = CommandLine.arguments.dropFirst().compactMap(Double.init)
func say(_ type: CGEventType, _ x: Double) {
  CGEvent(mouseEventSource: nil, mouseType: type, mouseCursorPosition: CGPoint(x: x, y: n[1]), mouseButton: .left)?.post(tap: .cghidEventTap)
}
say(.mouseMoved, n[0])
usleep(200_000)
say(.leftMouseDown, n[0])
usleep(300_000)
for i in 1...20 {
  say(.leftMouseDragged, n[0] + (n[2] - n[0]) * Double(i) / 20)
  usleep(20_000)
}
usleep(UInt32(n[3] * 1_000_000))
say(.leftMouseUp, n[2])
usleep(200_000)
