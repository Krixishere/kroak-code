//! The switches, sliders, rows of choices and plain lists of a Mac are the system's own: NSSwitch, NSSlider and
//! NSSegmentedControl lie on the page exactly where it drew its own ones, and a list opens as an NSMenu. The page says where they belong (app/lib/system-controls.ts) and
//! hears what the person did with them. Only macOS 26 has the glass ones; before that, and on Windows, the page's stay.
use serde::{Deserialize, Serialize};

#[derive(Deserialize, Clone, Copy, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Switch,
    Slider,
    Row,
}

/// One that is to lie on the page now. What isn't in the list goes.
#[derive(Deserialize)]
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub struct Control {
    id: isize,
    kind: Kind,
    x: f64,
    y: f64,
    w: f64,
    h: f64,
    value: f64,
    min: f64,
    max: f64,
    /// Of a row: what its parts say, and how wide each is.
    #[serde(default)]
    parts: Vec<(String, f64)>,
    /// How much of it can be seen where it scrolls: left, top, width, height.
    seen: (f64, f64, f64, f64),
}

/// How large the system makes them: the page draws its own ones to that size, so that nothing jumps.
#[derive(Serialize, Clone, Copy)]
pub struct Sizes {
    switch: (f64, f64),
    slider: f64,
}

#[derive(Serialize, Clone)]
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub struct Said {
    id: isize,
    value: f64,
    /// Let go of.
    done: bool,
}

#[derive(Deserialize)]
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub struct Choice {
    label: String,
    note: Option<String>,
}

#[cfg(target_os = "macos")]
mod mac {
    use super::*;
    use objc2::{DefinedClass, MainThreadMarker, MainThreadOnly, available, define_class, msg_send, rc::Retained, runtime::AnyObject, sel};
    use objc2_app_kit::{NSAnimatablePropertyContainer, NSControl, NSControlSize, NSEvent, NSMenu, NSMenuItem, NSResponder, NSSegmentedControl, NSSlider, NSSwitch, NSView};
    use objc2_foundation::{NSObject, NSPoint, NSRect, NSSize, NSString};
    use std::{cell::RefCell, collections::HashMap, sync::Mutex};
    use tauri::{AppHandle, Emitter};

    define_class!(
        // Nothing of NSObject is overridden.
        #[unsafe(super(NSObject))]
        #[thread_kind = MainThreadOnly]
        #[ivars = AppHandle]
        struct Ear;
        impl Ear {
            #[unsafe(method(moved:))]
            fn moved(&self, from: &NSControl) {
                let value = if let Some(s) = from.downcast_ref::<NSSwitch>() {
                    s.state() as f64
                } else if let Some(s) = from.downcast_ref::<NSSegmentedControl>() {
                    s.selectedSegment() as f64
                } else {
                    from.doubleValue()
                };
                let _ = self.ivars().emit("control", Said { id: from.tag(), value, done: NSEvent::pressedMouseButtons() & 1 == 0 });
            }
            #[unsafe(method(picked:))]
            fn picked(&self, item: &NSMenuItem) {
                *PICKED.lock().unwrap() = Some(item.tag());
            }
        }
    );

    define_class!(
        // Shows one control as far as the page can show it there, and lets every press beside it through to the page.
        #[unsafe(super(NSView, NSResponder, NSObject))]
        #[thread_kind = MainThreadOnly]
        struct Hole;
        impl Hole {
            #[unsafe(method_id(hitTest:))]
            fn hit(&self, at: NSPoint) -> Option<Retained<NSView>> {
                let hit: Option<Retained<NSView>> = unsafe { msg_send![super(self), hitTest: at] };
                hit.filter(|v| !std::ptr::eq(&**v, &**self as *const NSView))
            }
            #[unsafe(method(isFlipped))]
            fn flipped(&self) -> bool {
                true
            }
        }
    );

    static PICKED: Mutex<Option<isize>> = Mutex::new(None);

    struct Held {
        kind: Kind,
        hole: Retained<Hole>,
        view: Retained<NSControl>,
        parts: Vec<(String, f64)>,
    }
    struct Stage {
        page: Retained<NSView>,
        ear: Retained<Ear>,
        sizes: Sizes,
        held: HashMap<isize, Held>,
    }
    thread_local! {
        static STAGE: RefCell<Option<Stage>> = const { RefCell::new(None) };
    }

    fn make(kind: Kind, mtm: MainThreadMarker) -> Retained<NSControl> {
        match kind {
            Kind::Switch => Retained::into_super(NSSwitch::new(mtm)),
            Kind::Slider => {
                let s = NSSlider::new(mtm);
                s.setContinuous(true);
                Retained::into_super(s)
            }
            Kind::Row => Retained::into_super(NSSegmentedControl::new(mtm)),
        }
    }

    /// Once, when the window is there: `page` is the WKWebView.
    pub fn open(app: AppHandle, page: *mut AnyObject) {
        let Some(mtm) = MainThreadMarker::new() else { return };
        let Some(page) = (unsafe { Retained::retain(page as *mut NSView) }) else { return };
        let of = |kind| make(kind, mtm).intrinsicContentSize();
        let (a, b) = (of(Kind::Switch), of(Kind::Slider));
        let ear: Retained<Ear> = unsafe { msg_send![super(Ear::alloc(mtm).set_ivars(app)), init] };
        let stage = Stage { page, ear, sizes: Sizes { switch: (a.width, a.height), slider: b.height }, held: HashMap::new() };
        STAGE.with(|s| *s.borrow_mut() = Some(stage));
    }

    /// From the top left, as the page counts.
    fn from_top(page: &NSView, x: f64, y: f64, w: f64, h: f64) -> NSRect {
        let y = if page.isFlipped() { y } else { page.bounds().size.height - y - h };
        NSRect::new(NSPoint::new(x, y), NSSize::new(w, h))
    }

    /// A row takes the largest size the system has that still fits into the page's.
    fn fill(row: &NSSegmentedControl, parts: &[(String, f64)], wide: f64, high: f64) {
        row.setSegmentCount(parts.len() as isize);
        for (i, (words, part)) in parts.iter().enumerate() {
            row.setLabel_forSegment(&NSString::from_str(words), i as isize);
            row.setWidth_forSegment(*part, i as isize);
        }
        let sizes = if available!(macos = 26.0) { &[4, 3, 0][..] } else { &[3, 0][..] };
        for size in sizes {
            row.setControlSize(NSControlSize(*size));
            if row.intrinsicContentSize().height <= high + 1.0 {
                break;
            }
        }
        // What the page has around its parts is theirs here: the row ends where the page's does.
        let more = (wide - row.intrinsicContentSize().width) / parts.len().max(1) as f64;
        for (i, (_, part)) in parts.iter().enumerate() {
            row.setWidth_forSegment(part + more, i as isize);
        }
    }

    pub fn show(list: Vec<Control>) -> Option<Sizes> {
        if !available!(macos = 26.0) {
            return None;
        }
        let mtm = MainThreadMarker::new()?;
        STAGE.with(|stage| {
            let mut stage = stage.borrow_mut();
            let Stage { page, ear, sizes, held } = stage.as_mut()?;
            held.retain(|id, h| {
                let stays = list.iter().any(|c| c.id == *id && c.kind == h.kind);
                if !stays {
                    h.hole.removeFromSuperview();
                }
                stays
            });
            for c in list {
                let fresh = !held.contains_key(&c.id);
                let one = held.entry(c.id).or_insert_with(|| {
                    let hole: Retained<Hole> = unsafe { msg_send![Hole::alloc(mtm), init] };
                    hole.setClipsToBounds(true);
                    let view = make(c.kind, mtm);
                    view.setTag(c.id);
                    // The page under it has the name and the value for a screen reader, and the keys.
                    let _: () = unsafe { msg_send![&*view, setAccessibilityElement: false] };
                    view.setRefusesFirstResponder(true);
                    unsafe {
                        view.setTarget(Some(ear));
                        view.setAction(Some(sel!(moved:)));
                    }
                    hole.addSubview(&view);
                    Held { kind: c.kind, hole, view, parts: Vec::new() }
                });
                let (view, hole) = (&one.view, &one.hole);
                if let Some(row) = view.downcast_ref::<NSSegmentedControl>()
                    && one.parts != c.parts
                {
                    fill(row, &c.parts, c.w, c.h);
                    one.parts = c.parts;
                }
                let size = view.intrinsicContentSize();
                let (w, h) = (if c.kind == Kind::Slider { c.w } else { size.width }, size.height);
                let (sx, sy, sw, sh) = c.seen;
                let seen = from_top(page, sx, sy, sw, sh);
                if hole.frame() != seen {
                    hole.setFrame(seen);
                }
                let at = NSRect::new(NSPoint::new(c.x + (c.w - w) / 2.0 - sx, c.y + (c.h - h) / 2.0 - sy), NSSize::new(w, h));
                let at = view.frameForAlignmentRect(at);
                if view.frame() != at {
                    view.setFrame(at);
                }
                let value = c.value as isize;
                if let Some(s) = view.downcast_ref::<NSSwitch>() {
                    if s.state() != value {
                        if fresh { s.setState(value) } else { s.animator().setState(value) }
                    }
                } else if let Some(s) = view.downcast_ref::<NSSlider>() {
                    s.setMinValue(c.min);
                    s.setMaxValue(c.max);
                    if s.doubleValue() != c.value {
                        if fresh { s.setDoubleValue(c.value) } else { s.animator().setDoubleValue(c.value) }
                    }
                } else if let Some(s) = view.downcast_ref::<NSSegmentedControl>()
                    && s.selectedSegment() != value
                {
                    if fresh { s.setSelectedSegment(value) } else { s.animator().setSelectedSegment(value) }
                }
                if fresh {
                    page.addSubview(hole);
                }
            }
            Some(*sizes)
        })
    }

    /// Opens a menu over the button at `x`, `y`, the chosen line on top of it as with any button of the system, and comes
    /// back when it has closed. Whether something was picked is in `picked` a moment later.
    pub fn choose(list: Vec<Choice>, chosen: isize, x: f64, y: f64, w: f64, h: f64) -> bool {
        let Some(mtm) = MainThreadMarker::new() else { return false };
        let Some((page, ear)) = STAGE.with(|s| s.borrow().as_ref().map(|s| (s.page.clone(), s.ear.clone()))) else { return false };
        *PICKED.lock().unwrap() = None;
        let menu = NSMenu::new(mtm);
        menu.setAutoenablesItems(false);
        menu.setMinimumWidth(w);
        let mut over = None;
        for (i, c) in list.iter().enumerate() {
            let item = unsafe { NSMenuItem::initWithTitle_action_keyEquivalent(NSMenuItem::alloc(mtm), &NSString::from_str(&c.label), Some(sel!(picked:)), &NSString::new()) };
            unsafe { item.setTarget(Some(&ear)) };
            item.setTag(i as isize);
            if available!(macos = 14.4)
                && let Some(note) = &c.note
            {
                item.setSubtitle(Some(&NSString::from_str(note)));
            }
            if i as isize == chosen {
                item.setState(1);
                over = Some(item.clone());
            }
            menu.addItem(&item);
        }
        // The words of the line over the words of the button; a line is as high as the text and a little more.
        let at = from_top(&page, x - 10.0, y + (h - 24.0) / 2.0, 0.0, 0.0).origin;
        menu.popUpMenuPositioningItem_atLocation_inView(over.as_deref(), at, Some(&page))
    }
    pub fn picked() -> Option<isize> {
        PICKED.lock().unwrap().take()
    }

    /// For the pictures: says what lies on the page, and where.
    #[cfg(debug_assertions)]
    pub fn about() -> String {
        STAGE.with(|s| {
            let s = s.borrow();
            let Some(s) = s.as_ref() else { return "no stage".into() };
            let mut all: Vec<_> = s
                .held
                .iter()
                .map(|(id, h)| {
                    let f = h.view.convertRect_toView(h.view.bounds(), None);
                    format!("{id} {} at {:.0},{:.0} {:.0}x{:.0} value {}", h.view.class().name().to_string_lossy(), f.origin.x, f.origin.y, f.size.width, f.size.height, h.view.doubleValue())
                })
                .collect();
            all.sort();
            format!("flipped {}, switch {:?}, slider {}: {}", s.page.isFlipped(), s.sizes.switch, s.sizes.slider, all.join("; "))
        })
    }
}
#[cfg(target_os = "macos")]
pub use mac::open;

/// On the thread of the windows, after whatever it is doing now: a menu runs a loop of its own in there.
#[cfg(target_os = "macos")]
async fn there<T: Send + 'static>(app: &tauri::AppHandle, f: impl FnOnce() -> T + Send + 'static) -> Option<T> {
    let (tell, told) = tokio::sync::oneshot::channel();
    app.run_on_main_thread(move || drop(tell.send(f()))).ok()?;
    told.await.ok()
}

/// Null where the system has none of glass.
#[tauri::command]
pub async fn controls(app: tauri::AppHandle, list: Vec<Control>) -> Option<Sizes> {
    #[cfg(target_os = "macos")]
    return there(&app, move || mac::show(list)).await.flatten();
    #[cfg(not(target_os = "macos"))]
    {
        let _ = (app, list);
        None
    }
}

/// Which line was picked, if any.
#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn choose(app: tauri::AppHandle, list: Vec<Choice>, chosen: isize, x: f64, y: f64, w: f64, h: f64) -> Option<isize> {
    #[cfg(target_os = "macos")]
    {
        if !there(&app, move || mac::choose(list, chosen, x, y, w, h)).await? {
            return mac::picked();
        }
        // The system may say so a moment after it has closed the menu.
        for _ in 0..15 {
            if let Some(i) = mac::picked() {
                return Some(i);
            }
            tokio::time::sleep(std::time::Duration::from_millis(20)).await;
        }
        None
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = (app, list, chosen, x, y, w, h);
        None
    }
}

/// Every one that lies on the page, for the log beside the pictures.
#[cfg(debug_assertions)]
#[tauri::command]
pub async fn controls_about(app: tauri::AppHandle) -> String {
    #[cfg(target_os = "macos")]
    return there(&app, mac::about).await.unwrap_or_default();
    #[cfg(not(target_os = "macos"))]
    {
        let _ = app;
        String::new()
    }
}
