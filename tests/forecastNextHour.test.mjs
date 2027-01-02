import assert from "node:assert/strict";
import test from "node:test";
import ForecastNextHour from "../src/class/ForecastNextHour.mjs";

const BASE_TIME = 1_700_000_000;
const INTERVAL = 10 * 60;
const RAIN_CONDITIONS = ["DRIZZLE", "RAIN", "HEAVY_RAIN"];

test("Condition preserves every existing one-to-four segment output", () => {
    const cases = [
        ["C", [["CLEAR", 0, 0]]],
        ["R", [["CONSTANT", 0, 0]]],
        [
            "CR",
            [
                ["START", 1, 1, [["FIRST_AT", 1, "startTime"]]],
                ["CONSTANT", 1, 1],
            ],
        ],
        [
            "RC",
            [
                ["STOP", 0, 0, [["FIRST_AT", 0, "endTime"]]],
                ["CLEAR", 1, 1],
            ],
        ],
        [
            "RCR",
            [
                [
                    "STOP_START",
                    0,
                    2,
                    [
                        ["FIRST_AT", 0, "endTime"],
                        ["SECOND_AT", 2, "startTime"],
                    ],
                ],
                ["START", 2, 2, [["FIRST_AT", 2, "startTime"]]],
                ["CONSTANT", 2, 2],
            ],
        ],
        [
            "CRC",
            [
                [
                    "START_STOP",
                    1,
                    1,
                    [
                        ["FIRST_AT", 1, "startTime"],
                        ["SECOND_AT", 1, "endTime"],
                    ],
                ],
                ["STOP", 1, 1, [["FIRST_AT", 1, "endTime"]]],
                ["CLEAR", 2, 2],
            ],
        ],
        [
            "RCRC",
            [
                [
                    "STOP_START",
                    0,
                    2,
                    [
                        ["FIRST_AT", 0, "endTime"],
                        ["SECOND_AT", 2, "startTime"],
                    ],
                ],
                [
                    "START_STOP",
                    2,
                    2,
                    [
                        ["FIRST_AT", 2, "startTime"],
                        ["SECOND_AT", 2, "endTime"],
                    ],
                ],
                ["STOP", 2, 2, [["FIRST_AT", 2, "endTime"]]],
                ["CLEAR", 3, 3],
            ],
        ],
        [
            "CRCR",
            [
                [
                    "START_STOP",
                    1,
                    1,
                    [
                        ["FIRST_AT", 1, "startTime"],
                        ["SECOND_AT", 1, "endTime"],
                    ],
                ],
                [
                    "STOP_START",
                    1,
                    3,
                    [
                        ["FIRST_AT", 1, "endTime"],
                        ["SECOND_AT", 3, "startTime"],
                    ],
                ],
                ["START", 3, 3, [["FIRST_AT", 3, "startTime"]]],
                ["CONSTANT", 3, 3],
            ],
        ],
    ];

    for (const [pattern, specs] of cases) {
        const summaries = makeSummaries(pattern);
        const expected = materializeConditions(summaries, specs);
        assert.deepEqual(ForecastNextHour.Condition(summaries, "v2"), expected, pattern);
        assert.deepEqual(ForecastNextHour.Condition(summaries, "v3"), expected, pattern);
    }
});

test("Condition leaves patterns outside the eight original switch cases without a prompt", () => {
    for (const first of ["C", "R"]) {
        for (let length = 5; length <= 10; length++) {
            const pattern = Array.from({ length }, (_, index) => (index % 2 === 0 ? first : first === "C" ? "R" : "C")).join("");
            const summaries = makeSummaries(pattern);
            assert.deepEqual(ForecastNextHour.Condition(summaries, "v2"), [], pattern);
            assert.deepEqual(ForecastNextHour.Condition(summaries, "v3"), [], pattern);
        }
    }
});

test("Six intermittent segments retain the minutes and summaries without a matching condition", () => {
    const minutes = Array.from({ length: 71 }, (_, index) => {
        const raining = index < 10 || (index >= 20 && index < 30) || (index >= 40 && index < 50);
        return {
            precipitationChance: 100,
            precipitationIntensity: raining ? 1 : 0,
            startTime: BASE_TIME + index * 60,
        };
    });

    const normalized = ForecastNextHour.Minute(minutes, "未来两小时有间歇性小雨");
    const summaries = ForecastNextHour.Summary(normalized, "v2", "flatbuffer");
    const conditions = ForecastNextHour.Condition(summaries, "v2");

    assert.deepEqual(
        summaries.map(summary => summary.clear),
        [false, true, false, true, false, true],
    );
    assert.equal(normalized.length, 71);
    assert.deepEqual(conditions, []);
});

test("Summary uses the original 71-point window and leaves the final interval open", () => {
    const points = Array.from({ length: 85 }, (_, i) => ({
        startTime: BASE_TIME + i * 60,
        precipitationChance: 95,
        precipitationIntensity: i < 71 ? 5 : 0,
    }));
    const minutes = ForecastNextHour.Minute(points, "持续降雨");
    assert.equal(minutes.length, 85);
    for (const version of ["v2", "v3"]) {
        const summaries = ForecastNextHour.Summary(minutes, version, "flatbuffer");
        assert.equal(summaries.length, 1);
        assert.equal(summaries[0].endTime, undefined);
        const conditions = ForecastNextHour.Condition(summaries, version);
        assert.equal(conditions.length, 1);
        assert.equal(conditions[0].forecastToken, "CONSTANT");
        assert.equal(conditions[0].endTime, undefined);
    }
});

test("Condition preserves empty output for missing or unsupported non-alternating summaries", () => {
    assert.deepEqual(ForecastNextHour.Condition([], "v2"), []);
    assert.deepEqual(ForecastNextHour.Condition(makeSummaries("RRC"), "v2"), []);
});

function makeSummaries(pattern) {
    return [...pattern].map((symbol, index) => ({
        clear: symbol === "C",
        endTime: index === pattern.length - 1 ? undefined : BASE_TIME + (index + 1) * INTERVAL,
        maxCondition: symbol === "C" ? "CLEAR" : RAIN_CONDITIONS[index % RAIN_CONDITIONS.length],
        startTime: BASE_TIME + index * INTERVAL,
    }));
}

function materializeConditions(summaries, specs) {
    return specs.map(([forecastToken, beginIndex, endIndex, parameters = []], index) => ({
        beginCondition: summaries[beginIndex].maxCondition,
        endCondition: summaries[endIndex].maxCondition,
        forecastToken,
        parameters: parameters.map(([type, summaryIndex, field]) => ({ date: summaries[summaryIndex][field], type })),
        startTime: summaries[index].startTime,
        endTime: summaries[index].endTime,
    }));
}

test("freshness follows the last minute, including a valid dry minute", () => {
    const forecast = { minutes: [{ startTime: BASE_TIME, precipitationIntensity: 0 }] };
    assert.equal(ForecastNextHour.hasRemainingMinutes(forecast, BASE_TIME + 59), true);
    assert.equal(ForecastNextHour.hasRemainingMinutes(forecast, BASE_TIME + 60), false);
    for (const minutes of [undefined, [], [{}], [{ startTime: Number.NaN }], [{ startTime: Number.POSITIVE_INFINITY }]]) {
        assert.equal(ForecastNextHour.hasRemainingMinutes({ minutes }, BASE_TIME), false);
    }
});
