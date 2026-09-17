# EventLogger リファレンス

`EventLogger`は、ブラウザ上で発生したDOMイベントを記録し、JSONとして取得・保存するためのESモジュールです。

## 基本的な使い方

```js
import { EventLogger } from "./event-logger.js";

const logger = new EventLogger();

logger.configure(["click", "keydown", "input"]);
logger.start();

// 調査終了時
const result = logger.stop();
// または、停止と同時にJSONファイルを保存
logger.stopAndSave("event-log.json");
```

## API

### `configure(eventTypes)`

監視対象をイベント名またはイベント名の配列で追加します。同じイベントを複数回指定しても重複登録されません。監視中に呼び出すと例外になります。

対応イベント:

- フォーカス: `focus`, `blur`, `focusin`, `focusout`
- ポインター: `pointerdown`, `pointerup`, `pointermove`, `pointercancel`
- マウス: `mousedown`, `mouseup`, `mousemove`, `click`, `dblclick`
- キーボード: `keydown`, `keyup`
- 入力: `beforeinput`, `input`, `change`
- IME: `compositionstart`, `compositionupdate`, `compositionend`
- タッチ: `touchstart`, `touchmove`, `touchend`, `touchcancel`
- ホイール: `wheel`

戻り値は`EventLogger`自身です。

### `start()`

記録済みログを空にして監視を開始します。監視対象が未設定の場合は例外になります。すでに監視中の場合は何もしません。

### `stop()`

監視を終了し、記録結果を返します。停止中に呼び出した場合も現在の結果を返します。

### `stopAndSave(filename = "event-log.json")`

監視を終了し、記録結果をJSONファイルとしてダウンロードします。戻り値は`stop()`と同じ記録結果です。

### `stopAndOutput(callback)`

監視を終了し、`stop()`と同じ記録結果（`metadata`と`events`）を引数に、出力用コールバックを1回呼び出します。戻り値はコールバックに渡した記録結果です。出力形式や出力先を組み込み側でカスタマイズできます。

```js
function outputLogs(result) {
    console.table(result.events.map((event) => ({
        time: event.recordedAt,
        type: event.properties.type
    })));
}

// 調査終了時
logger.stopAndOutput(outputLogs);
```

コールバックは同期的に実行され、戻り値は使用しません。Promiseの完了は待ちません。関数以外を渡すと、監視を停止する前に`TypeError`を投げます。コールバックが例外を投げた場合は呼び出し元へ伝播しますが、監視は停止済みでログも保持されます。停止中に呼び出した場合も、その時点の記録結果をコールバックに渡します。

### `getResult()`

その時点の記録結果を返します。監視は継続します。

### `reset()`

監視中であれば停止した後、設定、ログ、開始・終了時刻をすべて初期化します。

## 高頻度イベントの間引き

`pointermove`, `mousemove`, `touchmove`, `wheel`は、イベント種別ごとに最大100ミリ秒に1件記録します。各時間枠で最初に発生したイベントを記録し、続くイベントは破棄します。他のイベントは間引きません。

`start()`および`reset()`を呼び出すと、間引きに使用する時刻も初期化されます。

## 記録結果

```js
{
    metadata: {
        startedAt: "2026-01-01T00:00:00.000Z",
        endedAt: "2026-01-01T00:01:00.000Z",
        userAgent: "...",
        url: "https://example.com/",
        eventCount: 1,
        configuredEvents: [
            { type: "click", capture: false }
        ]
    },
    events: [
        {
            sequence: 1,
            recordedAt: "2026-01-01T00:00:01.000Z",
            performanceTime: 1234.5,
            eventClass: "PointerEvent",
            prototypeChain: ["PointerEvent", "MouseEvent", "UIEvent", "Event"],
            activeElement: {},
            composedPath: [],
            properties: {}
        }
    ]
}
```

オブジェクトや配列は最大5階層まで展開され、それより深い値には`truncated: true`が設定されます。プロパティ値を変換できなかった場合、そのプロパティには`valueType: "SerializationError"`とエラーメッセージが記録されます。

## 注意事項

ログにはキー入力、入力中の文字列、ファイル名、ページURL、要素のIDやクラス名などが含まれる可能性があります。ログを第三者へ共有する前に、機密情報や個人情報が含まれていないことを確認してください。

ログは停止するまでメモリ上に保持されます。長時間の記録では、必要なイベントだけを設定してください。

## テスト

Node.js 18以降で次を実行します。

```sh
node --test lab/event-logger/event-logger.test.mjs
```
