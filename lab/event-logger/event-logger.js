// event-logger.js

const SUPPORTED_EVENTS = new Set([
    // Focus
    "focus",
    "blur",
    "focusin",
    "focusout",

    // Pointer
    "pointerdown",
    "pointerup",
    "pointermove",
    "pointercancel",

    // Mouse
    "mousedown",
    "mouseup",
    "mousemove",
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
    "touchmove",
    "touchend",
    "touchcancel",

    // Wheel
    "wheel"
]);

const CAPTURE_EVENTS = new Set([
    "focus",
    "blur"
]);

const MAX_SERIALIZE_DEPTH = 5;

const HIGH_FREQUENCY_EVENTS = new Set([
    "pointermove",
    "mousemove",
    "touchmove",
    "wheel"
]);

const HIGH_FREQUENCY_EVENT_INTERVAL_MS = 100;

/**
 * DOMイベントを記録し、JSONファイルや任意の形式で出力するロガー。
 */
export class EventLogger {
    constructor() {
        this._settings = [];
        this._logs = [];
        this._listeners = [];
        this._isRunning = false;
        this._startTime = null;
        this._endTime = null;
        this._lastRecordedTimes = new Map();

        this._handleEvent = this._handleEvent.bind(this);
    }

    /**
     * API (1)
     * 監視するイベントを設定する。
     *
     * すべてdocumentに登録する。
     * focus / blurはバブリングしないため、キャプチャフェーズで監視する。
     *
     * @param {string|string[]} eventTypes
     *     イベント名またはイベント名の配列
     * @returns {EventLogger}
     */
    configure(eventTypes) {
        if (this._isRunning) {
            throw new Error(
                "監視中は設定を変更できません。" +
                "先に stop() を実行してください。"
            );
        }

        const types = Array.isArray(eventTypes)
            ? eventTypes
            : [eventTypes];

        for (const type of types) {
            if (typeof type !== "string") {
                throw new TypeError(
                    "イベント名は文字列で指定してください。"
                );
            }

            if (!SUPPORTED_EVENTS.has(type)) {
                throw new Error(
                    `未対応のイベントです: ${type}`
                );
            }

            const capture = CAPTURE_EVENTS.has(type);

            const alreadyConfigured = this._settings.some(
                (setting) =>
                    setting.type === type &&
                    setting.capture === capture
            );

            if (alreadyConfigured) {
                continue;
            }

            this._settings.push({
                target: document,
                type,
                capture
            });
        }

        return this;
    }

    /**
     * API (2)
     * 監視を開始する。
     */
    start() {
        if (this._isRunning) {
            return;
        }

        if (this._settings.length === 0) {
            throw new Error(
                "監視するイベントが設定されていません。"
            );
        }

        this._logs = [];
        this._listeners = [];
        this._startTime = new Date();
        this._endTime = null;
        this._lastRecordedTimes.clear();

        for (const setting of this._settings) {
            setting.target.addEventListener(
                setting.type,
                this._handleEvent,
                setting.capture
            );

            this._listeners.push({
                ...setting
            });
        }

        this._isRunning = true;
    }

    /**
     * 監視を終了する。
     *
     * @returns {Object} 記録結果
     */
    stop() {
        if (!this._isRunning) {
            return this.getResult();
        }

        for (const listener of this._listeners) {
            listener.target.removeEventListener(
                listener.type,
                this._handleEvent,
                listener.capture
            );
        }

        this._listeners = [];
        this._isRunning = false;
        this._endTime = new Date();

        return this.getResult();
    }

    /**
     * API (3)
     * 監視を終了し、ログをJSONファイルとして出力する。
     *
     * @param {string} filename 出力ファイル名
     * @returns {Object} 記録結果
     */
    stopAndSave(filename = "event-log.json") {
        const result = this.stop();
        const json = JSON.stringify(result, null, 2);

        const blob = new Blob(
            [json],
            {
                type: "application/json;charset=utf-8"
            }
        );

        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");

        anchor.href = url;
        anchor.download = filename;
        anchor.style.display = "none";

        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();

        /*
         * click直後にURLを破棄すると、一部環境で
         * ダウンロードが開始されないことがあるため、
         * 次のタスクで破棄する。
         */
        setTimeout(() => {
            URL.revokeObjectURL(url);
        }, 0);

        return result;
    }

    /**
     * API (4)
     * 監視を終了し、記録結果をコールバックに渡して出力する。
     * コールバックは同期的に1回呼び出し、戻り値は使用しない。
     * 例外は呼び出し元へ伝播するが、監視は停止済みとなる。
     *
     * @param {function(Object): void} callback 記録結果の出力処理
     * @returns {Object} 記録結果
     */
    stopAndOutput(callback) {
        if (typeof callback !== "function") {
            throw new TypeError(
                "ログ出力用のコールバックは関数で指定してください。"
            );
        }

        const result = this.stop();
        callback(result);

        return result;
    }

    /**
     * 現在の記録結果を取得する。
     *
     * @returns {Object}
     */
    getResult() {
        return {
            metadata: {
                startedAt: this._startTime
                    ? this._startTime.toISOString()
                    : null,

                endedAt: this._endTime
                    ? this._endTime.toISOString()
                    : null,

                userAgent: navigator.userAgent,
                url: location.href,
                eventCount: this._logs.length,

                configuredEvents: this._settings.map(
                    (setting) => ({
                        type: setting.type,
                        capture: setting.capture
                    })
                )
            },

            events: [...this._logs]
        };
    }

    /**
     * 設定とログをすべて初期化する。
     */
    reset() {
        if (this._isRunning) {
            this.stop();
        }

        this._settings = [];
        this._logs = [];
        this._listeners = [];
        this._startTime = null;
        this._endTime = null;
        this._lastRecordedTimes.clear();
    }

    /**
     * イベントハンドラ。
     *
     * @param {Event} event
     * @private
     */
    _handleEvent(event) {
        const performanceTime = performance.now();

        if (HIGH_FREQUENCY_EVENTS.has(event.type)) {
            const lastRecordedTime =
                this._lastRecordedTimes.get(event.type);

            if (
                lastRecordedTime !== undefined &&
                performanceTime - lastRecordedTime <
                    HIGH_FREQUENCY_EVENT_INTERVAL_MS
            ) {
                return;
            }
        }

        this._logs.push(
            this._serializeEvent(
                event,
                performanceTime
            )
        );

        if (HIGH_FREQUENCY_EVENTS.has(event.type)) {
            this._lastRecordedTimes.set(
                event.type,
                performanceTime
            );
        }
    }

    /**
     * EventオブジェクトをJSON化可能な形式に変換する。
     *
     * @param {Event} event
     * @param {number} performanceTime 記録時刻
     * @returns {Object}
     * @private
     */
    _serializeEvent(event, performanceTime) {
        const properties =
            this._collectEventProperties(event);

        const ownerDocument =
            event.target?.ownerDocument ?? document;

        return {
            sequence: this._logs.length + 1,
            recordedAt: new Date().toISOString(),
            performanceTime,

            eventClass:
                event.constructor?.name ?? "Event",

            prototypeChain:
                this._getPrototypeChain(event),

            activeElement: this._serializeNode(
                ownerDocument.activeElement
            ),

            composedPath:
                typeof event.composedPath === "function"
                    ? event.composedPath().map(
                        (node) =>
                            this._serializeNode(node)
                    )
                    : [],

            properties
        };
    }

    /**
     * Eventのプロトタイプチェーンを走査し、
     * 取得可能なプロパティを集める。
     *
     * @param {Event} event
     * @returns {Object}
     * @private
     */
    _collectEventProperties(event) {
        const result = {};
        const propertyNames = new Set();

        let current = event;

        while (
            current &&
            current !== Object.prototype
        ) {
            for (
                const name of
                Object.getOwnPropertyNames(current)
            ) {
                propertyNames.add(name);
            }

            current = Object.getPrototypeOf(current);
        }

        for (const name of propertyNames) {
            if (name === "constructor") {
                continue;
            }

            let value;

            try {
                value = event[name];
            } catch (error) {
                result[name] = {
                    valueType: "PropertyAccessError",
                    message: String(error)
                };

                continue;
            }

            /*
             * preventDefault()やcomposedPath()などの
             * メソッドは、通常のプロパティ一覧から除外する。
             *
             * composedPath()は_serializeEvent()で
             * 明示的に呼び出している。
             */
            if (typeof value === "function") {
                continue;
            }

            try {
                result[name] =
                    this._serializeValue(value);
            } catch (error) {
                result[name] = {
                    valueType: "SerializationError",
                    message: String(error)
                };
            }
        }

        /*
         * eventPhaseの数値に対応する名称も追加する。
         */
        if (
            Object.prototype.hasOwnProperty.call(
                result,
                "eventPhase"
            )
        ) {
            result.eventPhaseName =
                this._eventPhaseToString(
                    event.eventPhase
                );
        }

        return result;
    }
        /**
     * 任意の値をJSON化可能な形式へ変換する。
     *
     * @param {*} value
     * @param {WeakSet<object>} visited
     * @param {number} depth
     * @returns {*}
     * @private
     */
    _serializeValue(
        value,
        visited = new WeakSet(),
        depth = 0
    ) {
        if (value === null) {
            return null;
        }

        const valueType = typeof value;

        if (
            valueType === "string" ||
            valueType === "number" ||
            valueType === "boolean"
        ) {
            return value;
        }

        if (valueType === "undefined") {
            return {
                valueType: "undefined"
            };
        }

        if (valueType === "bigint") {
            return {
                valueType: "bigint",
                value: value.toString()
            };
        }

        if (valueType === "symbol") {
            return {
                valueType: "symbol",
                value: String(value)
            };
        }

        if (valueType === "function") {
            return {
                valueType: "function",
                name: value.name || null
            };
        }

        /*
         * Window、Document、Element、Nodeなどは
         * DOMノード用の形式に変換する。
         */
        if (this._isDomNodeLike(value)) {
            return this._serializeNode(value);
        }

        /*
         * TouchListは通常のオブジェクト列挙では
         * 内容を取得しにくいため、配列に変換する。
         */
        if (this._isTouchList(value)) {
            return Array.from(
                value,
                (touch) =>
                    this._serializeTouch(touch)
            );
        }

        if (this._isTouch(value)) {
            return this._serializeTouch(value);
        }

        if (this._isFileList(value)) {
            return Array.from(
                value,
                (file) =>
                    this._serializeFile(file)
            );
        }

        if (
            typeof File !== "undefined" &&
            value instanceof File
        ) {
            return this._serializeFile(value);
        }

        if (
            typeof DataTransfer !== "undefined" &&
            value instanceof DataTransfer
        ) {
            return this._serializeDataTransfer(value);
        }

        if (
            typeof DOMRect !== "undefined" &&
            value instanceof DOMRect
        ) {
            return this._serializeDomRect(value);
        }

        if (value instanceof Date) {
            return value.toISOString();
        }

        /*
         * 配列を含むオブジェクトを深く展開し続けると、
         * ログが巨大化するため、最大階層で打ち切る。
         */
        if (
            valueType === "object" &&
            depth >= MAX_SERIALIZE_DEPTH
        ) {
            return {
                valueType:
                    value.constructor?.name ?? "Object",
                truncated: true
            };
        }

        if (Array.isArray(value)) {
            if (visited.has(value)) {
                return {
                    valueType: "Array",
                    circular: true
                };
            }

            visited.add(value);

            return value.map(
                (item) =>
                    this._serializeValue(
                        item,
                        visited,
                        depth + 1
                    )
            );
        }

        if (
            typeof StaticRange !== "undefined" &&
            value instanceof StaticRange
        ) {
            return this._serializeStaticRange(value);
        }

        if (
            typeof InputDeviceCapabilities
                !== "undefined" &&
            value instanceof InputDeviceCapabilities
        ) {
            return {
                firesTouchEvents:
                    value.firesTouchEvents
            };
        }

        if (valueType === "object") {
            if (visited.has(value)) {
                return {
                    valueType:
                        value.constructor?.name ??
                        "Object",

                    circular: true
                };
            }

            visited.add(value);

            const result = {
                valueType:
                    value.constructor?.name ?? "Object"
            };

            /*
             * 通常のオブジェクトについては、
             * 列挙可能なプロパティを再帰的に取得する。
             */
            for (const key of Object.keys(value)) {
                try {
                    result[key] =
                        this._serializeValue(
                            value[key],
                            visited,
                            depth + 1
                        );
                } catch (error) {
                    result[key] = {
                        valueType:
                            "SerializationError",

                        message: String(error)
                    };
                }
            }

            return result;
        }

        return String(value);
    }

    /**
     * プロトタイプチェーン上のクラス名を取得する。
     *
     * 例:
     * PointerEvent
     * → MouseEvent
     * → UIEvent
     * → Event
     *
     * @param {*} value
     * @returns {string[]}
     * @private
     */
    _getPrototypeChain(value) {
        const result = [];
        let current = value;

        while (
            current &&
            current !== Object.prototype
        ) {
            const name =
                current.constructor?.name;

            if (
                name &&
                result[result.length - 1] !== name
            ) {
                result.push(name);
            }

            current =
                Object.getPrototypeOf(current);
        }

        return result;
    }

    /**
     * DOMノードを識別可能なオブジェクトへ変換する。
     *
     * @param {*} node
     * @returns {Object|null}
     * @private
     */
    _serializeNode(node) {
        if (node == null) {
            return null;
        }

        if (
            typeof Window !== "undefined" &&
            node instanceof Window
        ) {
            return {
                nodeType: "Window",
                description: "window"
            };
        }

        if (
            typeof Document !== "undefined" &&
            node instanceof Document
        ) {
            return {
                nodeType: "Document",
                description: "document",
                url: node.location?.href ?? null
            };
        }

        if (
            typeof Element !== "undefined" &&
            node instanceof Element
        ) {
            return {
                nodeType: "Element",
                tagName: node.tagName,
                id: node.id || null,

                className:
                    typeof node.className === "string"
                        ? node.className
                        : null,

                name:
                    node.getAttribute("name"),

                type:
                    node.getAttribute("type"),

                role:
                    node.getAttribute("role"),

                contentEditable:
                    node.isContentEditable,

                selector:
                    this._createSelector(node)
            };
        }

        if (
            typeof Node !== "undefined" &&
            node instanceof Node
        ) {
            return {
                nodeType: node.nodeType,
                nodeName: node.nodeName
            };
        }

        return {
            nodeType: typeof node,
            description: String(node)
        };
    }

    /**
     * TouchをJSON化可能な形式へ変換する。
     *
     * @param {*} touch
     * @returns {Object}
     * @private
     */
    _serializeTouch(touch) {
        return {
            identifier: touch.identifier,

            target:
                this._serializeNode(touch.target),

            clientX: touch.clientX,
            clientY: touch.clientY,

            pageX: touch.pageX,
            pageY: touch.pageY,

            screenX: touch.screenX,
            screenY: touch.screenY,

            radiusX: touch.radiusX,
            radiusY: touch.radiusY,

            rotationAngle:
                touch.rotationAngle,

            force: touch.force
        };
    }

    /**
     * FileをJSON化可能な形式へ変換する。
     *
     * @param {File} file
     * @returns {Object}
     * @private
     */
    _serializeFile(file) {
        return {
            name: file.name,
            size: file.size,
            type: file.type,
            lastModified: file.lastModified
        };
    }

    /**
     * DataTransferをJSON化可能な形式へ変換する。
     *
     * @param {DataTransfer} dataTransfer
     * @returns {Object}
     * @private
     */
    _serializeDataTransfer(dataTransfer) {
        return {
            dropEffect:
                dataTransfer.dropEffect,

            effectAllowed:
                dataTransfer.effectAllowed,

            types: Array.from(
                dataTransfer.types ?? []
            ),

            files: Array.from(
                dataTransfer.files ?? [],
                (file) =>
                    this._serializeFile(file)
            )
        };
    }
        /**
     * StaticRangeをJSON化可能な形式へ変換する。
     *
     * beforeinputイベントのgetTargetRanges()などで
     * 利用される可能性がある。
     *
     * @param {StaticRange} range
     * @returns {Object}
     * @private
     */
    _serializeStaticRange(range) {
        return {
            startContainer:
                this._serializeNode(
                    range.startContainer
                ),

            startOffset:
                range.startOffset,

            endContainer:
                this._serializeNode(
                    range.endContainer
                ),

            endOffset:
                range.endOffset,

            collapsed:
                range.collapsed
        };
    }

    /**
     * DOMRectをJSON化可能な形式へ変換する。
     *
     * @param {DOMRect} rect
     * @returns {Object}
     * @private
     */
    _serializeDomRect(rect) {
        return {
            x: rect.x,
            y: rect.y,

            width: rect.width,
            height: rect.height,

            top: rect.top,
            right: rect.right,
            bottom: rect.bottom,
            left: rect.left
        };
    }

    /**
     * 値がDOMノード系オブジェクトか判定する。
     *
     * @param {*} value
     * @returns {boolean}
     * @private
     */
    _isDomNodeLike(value) {
        return (
            (
                typeof Window !== "undefined" &&
                value instanceof Window
            ) ||
            (
                typeof Node !== "undefined" &&
                value instanceof Node
            )
        );
    }

    /**
     * 値がTouchListか判定する。
     *
     * @param {*} value
     * @returns {boolean}
     * @private
     */
    _isTouchList(value) {
        return (
            typeof TouchList !== "undefined" &&
            value instanceof TouchList
        );
    }

    /**
     * 値がTouchか判定する。
     *
     * @param {*} value
     * @returns {boolean}
     * @private
     */
    _isTouch(value) {
        return (
            typeof Touch !== "undefined" &&
            value instanceof Touch
        );
    }

    /**
     * 値がFileListか判定する。
     *
     * @param {*} value
     * @returns {boolean}
     * @private
     */
    _isFileList(value) {
        return (
            typeof FileList !== "undefined" &&
            value instanceof FileList
        );
    }

    /**
     * 簡易的なCSSセレクタ表現を生成する。
     *
     * @param {Element} element
     * @returns {string}
     * @private
     */
    _createSelector(element) {
        if (element.id) {
            return `#${CSS.escape(element.id)}`;
        }

        const parts = [];
        let current = element;

        const ownerDocument =
            element.ownerDocument ?? document;

        while (
            current &&
            current.nodeType === Node.ELEMENT_NODE &&
            current !== ownerDocument.documentElement
        ) {
            let part =
                current.tagName.toLowerCase();

            if (current.classList.length > 0) {
                part += Array.from(
                    current.classList
                )
                    .slice(0, 3)
                    .map(
                        (name) =>
                            `.${CSS.escape(name)}`
                    )
                    .join("");
            }

            const parent =
                current.parentElement;

            if (parent) {
                const sameTagElements =
                    Array.from(parent.children)
                        .filter(
                            (child) =>
                                child.tagName ===
                                current.tagName
                        );

                if (sameTagElements.length > 1) {
                    const index =
                        sameTagElements.indexOf(
                            current
                        ) + 1;

                    part +=
                        `:nth-of-type(${index})`;
                }
            }

            parts.unshift(part);
            current = parent;
        }

        return parts.join(" > ");
    }

    /**
     * eventPhaseを文字列化する。
     *
     * @param {number} phase
     * @returns {string}
     * @private
     */
    _eventPhaseToString(phase) {
        switch (phase) {
        case Event.CAPTURING_PHASE:
            return "capturing";

        case Event.AT_TARGET:
            return "at-target";

        case Event.BUBBLING_PHASE:
            return "bubbling";

        default:
            return "none";
        }
    }
}
