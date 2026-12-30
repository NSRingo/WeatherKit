import assert from "node:assert/strict";
import test from "node:test";
import { ByteBuffer } from "flatbuffers";
import ForecastNextHour from "../src/class/ForecastNextHour.mjs";
import Weather from "../src/class/Weather.mjs";
import WeatherKit2 from "../src/class/WeatherKit2.mjs";

const BASE_TIME = 1_700_000_000;

test("雨夹雪优先匹配完整短语而不是后续的雪", () => {
    assert.equal(ForecastNextHour.PrecipitationType("未来一小时有雨夹雪"), "SLEET");

    const { conditions, summaries } = makeNextHour("未来一小时有雨夹雪");
    assert.equal(summaries[0].condition, "SLEET");
    assert.equal(conditions[0].beginCondition, "SLEET");
    assert.equal(conditions[0].endCondition, "SLEET");
});

test("WK2 下一小时保留小雪、冰雹及其可能降水条件", () => {
    for (const [description, intensity, type] of [
        ["未来一小时有小雪", 1, "FLURRIES"],
        ["未来一小时有冰雹", 1, "HAIL"],
        ["未来一小时有小雪", 0.2, "POSSIBLE_FLURRIES"],
        ["未来一小时有冰雹", 0.2, "POSSIBLE_HAIL"],
    ]) {
        const { conditions } = makeNextHour(description, intensity);
        assert.deepEqual(conditions.map(condition => condition.beginCondition), [type], description);
        assert.deepEqual(conditions.map(condition => condition.endCondition), [type], description);
    }
});

test("WeatherKit2 编码时跳过未知 ConditionType，避免被 FlatBuffer 默认成 CLEAR", () => {
    const data = {
        condition: [makeCondition("FUTURE_TYPE", BASE_TIME), makeCondition("RAIN", BASE_TIME + 60)],
        forecastStart: BASE_TIME,
        forecastEnd: BASE_TIME + 120,
        minutes: [],
        summary: [],
    };

    const rawBody = WeatherKit2.encode(undefined, { forecastNextHour: data });
    const decoded = WeatherKit2.decode(new ByteBuffer(rawBody), ["forecastNextHour"]);

    assert.deepEqual(
        decoded.forecastNextHour.condition.map(condition => condition.beginCondition),
        ["RAIN"],
    );
});

test("未知 provider 天气代码不生成覆盖字段，已知降雨映射按目标版本生成", () => {
    assert.deepEqual(Weather.ConvertWeatherCodeField("PROVIDER_FUTURE_VALUE"), {});
    assert.deepEqual(Weather.ConvertWeatherCodeField("PROVIDER_FUTURE_VALUE", "v3"), {});
    assert.deepEqual(Weather.ConvertWeatherCodeField("中雨"), { conditionCode: "RAIN" });
    assert.deepEqual(Weather.ConvertWeatherCodeField("中雨", "v2"), { conditionCode: "RAIN" });
    assert.deepEqual(Weather.ConvertWeatherCodeField("中雨", "v3"), { conditionCode: ["RAIN"] });

    const apple = [{ forecastStart: BASE_TIME, conditionCode: "CLOUDY" }];
    const provider = [{ forecastStart: BASE_TIME, ...Weather.ConvertWeatherCodeField("PROVIDER_FUTURE_VALUE") }];
    Weather.mergeForecast(apple, provider);
    assert.equal(apple[0].conditionCode, "CLOUDY");
});

test("降水量按目标版本生成标量或完整范围", () => {
    assert.equal(Weather.ConvertPrecipitationAmount(1.25), 1.25);
    assert.equal(Weather.ConvertPrecipitationAmount(1.25, "v2"), 1.25);
    assert.deepEqual(Weather.ConvertPrecipitationAmount(1.25, "v3"), { expected: 1.25, minimum: 1.25, maximum: 1.25 });
    assert.deepEqual(Weather.ConvertPrecipitationAmount(0, "v3"), { expected: 0, minimum: 0, maximum: 0 });
    assert.equal(Weather.ConvertPrecipitationAmount(undefined, "v3"), undefined);
    assert.ok(Number.isNaN(Weather.ConvertPrecipitationAmount(Number.NaN, "v3")));
    assert.equal(Weather.ConvertPrecipitationAmount(Number.POSITIVE_INFINITY, "v3"), Number.POSITIVE_INFINITY);
});

function makeNextHour(description, precipitationIntensity = 1) {
    const minutes = Array.from({ length: 3 }, (_, index) => ({
        precipitationChance: 100,
        precipitationIntensity,
        startTime: BASE_TIME + index * 60,
    }));
    const normalized = ForecastNextHour.Minute(minutes, description);
    const summaries = ForecastNextHour.Summary(normalized);
    return { conditions: ForecastNextHour.Condition(summaries), summaries };
}

function makeCondition(condition, startTime) {
    return {
        beginCondition: condition,
        endCondition: condition,
        endTime: 0,
        forecastToken: "CONSTANT",
        parameters: [],
        startTime,
    };
}
