import { EventLogger } from "./event-logger.js";

const logger = new EventLogger();

logger.configure([
    // Focus
    "focus",
    "blur",
    "focusin",
    "focusout",

    // Pointer
    "pointerdown",
    "pointerup",
    "pointercancel",

    // Mouse
    "mousedown",
    "mouseup",
    "click",
    "dblclick",

    // Keyboard
    "keydown",
    "keyup",

    // Input
    "beforeinput",
    "input",
    "change",

    // IME composition
    "compositionstart",
    "compositionupdate",
    "compositionend",

    // Touch
    "touchstart",
    "touchend",
    "touchcancel",

    // Wheel
    "wheel"
]);

logger.start();

// 調査終了時
// logger.stopAndSave("event-log.json");