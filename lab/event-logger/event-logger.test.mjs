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
