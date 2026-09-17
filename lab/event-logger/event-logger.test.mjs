import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const sourceUrl = new URL("./event-logger.js", import.meta.url);
const source = await readFile(sourceUrl, "utf8");
const moduleUrl = `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
const { EventLogger } = await import(moduleUrl);

function createLogger() {
    const logger = new EventLogger();

    globalThis.document = {
        activeElement: null
    };

    return logger;
}

function createEvent(type, properties = {}) {
    return {
        type,
        target: null,
        ...properties
    };
}

function createRunningLogger(t) {
    for (const [name, value] of Object.entries({
        document: Object.assign(new EventTarget(), { activeElement: null }),
        navigator: { userAgent: "test" },
        location: { href: "https://example.com/" }
    })) {
        const descriptor = Object.getOwnPropertyDescriptor(globalThis, name);
        Object.defineProperty(globalThis, name, {
            configurable: true,
            writable: true,
            value
        });
        t.after(() => {
            if (descriptor) {
                Object.defineProperty(globalThis, name, descriptor);
            } else {
                delete globalThis[name];
            }
        });
    }

    const logger = new EventLogger();
    logger.configure("click");
    logger.start();
    document.dispatchEvent(new Event("click"));
    return logger;
}

test("停止して記録結果をコールバックへ1回渡す", (t) => {
    const logger = createRunningLogger(t);
    let received;
    let calls = 0;

    const result = logger.stopAndOutput((data) => {
        calls += 1;
        received = data;
        assert.ok(data.metadata.endedAt);
        document.dispatchEvent(new Event("click"));
        assert.equal(logger.getResult().metadata.eventCount, 1);
        return "ignored";
    });

    assert.equal(calls, 1);
    assert.equal(result, received);
    assert.equal(result.metadata.eventCount, 1);
    assert.equal(result.events[0].properties.type, "click");
});

test("不正なコールバックでは監視を停止しない", (t) => {
    const logger = createRunningLogger(t);

    for (const callback of [undefined, null, "output", {}]) {
        assert.throws(() => logger.stopAndOutput(callback), TypeError);
    }

    document.dispatchEvent(new Event("click"));
    assert.equal(logger.getResult().metadata.eventCount, 2);
    assert.equal(logger.getResult().metadata.endedAt, null);
    logger.stop();
});

test("コールバックの例外後も停止済みのログを再出力できる", (t) => {
    const logger = createRunningLogger(t);
    const failure = new Error("output failed");

    assert.throws(() => logger.stopAndOutput(() => {
        throw failure;
    }), (error) => error === failure);

    const saved = logger.getResult();
    document.dispatchEvent(new Event("click"));
    let calls = 0;
    logger.stopAndOutput((result) => {
        calls += 1;
        assert.deepEqual(result, saved);
    });
    assert.equal(calls, 1);
    assert.ok(saved.metadata.endedAt);
    assert.equal(saved.metadata.eventCount, 1);
});

test("深い配列を最大深度で打ち切る", () => {
    const logger = createLogger();
    const nested = [[[[[["too deep"]]]]]];

    assert.deepEqual(
        logger._serializeValue(nested),
        [[[[[{
            valueType: "Array",
            truncated: true
        }]]]]]
    );
});

test("プロパティのシリアライズ例外を記録する", () => {
    const logger = createLogger();
    const brokenValue = new Proxy({}, {
        ownKeys() {
            throw new Error("cannot enumerate");
        }
    });

    const properties = logger._collectEventProperties(
        createEvent("custom", { brokenValue })
    );

    assert.deepEqual(properties.brokenValue, {
        valueType: "SerializationError",
        message: "Error: cannot enumerate"
    });
});

test("高頻度イベントを100ミリ秒ごとに間引く", () => {
    const logger = createLogger();
    let now = 1000;

    globalThis.performance = {
        now: () => now
    };

    logger._handleEvent(createEvent("pointermove"));
    now = 1050;
    logger._handleEvent(createEvent("pointermove"));
    now = 1100;
    logger._handleEvent(createEvent("pointermove"));

    assert.equal(logger._logs.length, 2);
    assert.deepEqual(
        logger._logs.map((event) => event.performanceTime),
        [1000, 1100]
    );
});

test("異なる高頻度イベントは個別に間引く", () => {
    const logger = createLogger();
    let now = 2000;

    globalThis.performance = {
        now: () => now
    };

    logger._handleEvent(createEvent("pointermove"));
    now = 2010;
    logger._handleEvent(createEvent("wheel"));

    assert.equal(logger._logs.length, 2);
});

test("通常イベントは間引かない", () => {
    const logger = createLogger();

    globalThis.performance = {
        now: () => 3000
    };

    logger._handleEvent(createEvent("click"));
    logger._handleEvent(createEvent("click"));

    assert.equal(logger._logs.length, 2);
});
