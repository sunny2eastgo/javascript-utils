import { EventLogger } from "./event-logger.js";

const logger = new EventLogger();

// 出力する項目や形式は組み込み側で自由に変更できます。
function outputLogs(result) {
    console.log("イベント数:", result.metadata.eventCount);
    console.table(result.events.map((event) => ({
        sequence: event.sequence,
        recordedAt: event.recordedAt,
        type: event.properties.type,
        target: event.properties.target?.selector ?? null
    })));
}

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
// logger.stopAndOutput(outputLogs);
// または、JSONファイルとして保存
// logger.stopAndSave("event-log.json");
