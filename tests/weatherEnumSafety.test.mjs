import assert from "node:assert/strict";
import test from "node:test";
import { ByteBuffer } from "flatbuffers";
import ForecastNextHour from "../src/class/ForecastNextHour.mjs";
import Weather from "../src/class/Weather.mjs";
import WeatherKit from "../src/class/WeatherKit.mjs";
const WeatherKit2 = WeatherKit.getProcessor("v2");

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

test("未知 ConditionType 隔离整个产品，避免被 FlatBuffer 默认成 CLEAR", () => {
    const data = {
        condition: [makeCondition("FUTURE_TYPE", BASE_TIME), makeCondition("RAIN", BASE_TIME + 60)],
        forecastStart: BASE_TIME,
        forecastEnd: BASE_TIME + 120,
        minutes: [],
        summary: [],
    };

    const original = WeatherKit2.encode(undefined, { forecastNextHour: { ...data, condition: [data.condition[1]] } });
    const result = WeatherKit2.encode(new ByteBuffer(original), { forecastNextHour: data });
    assert.deepEqual(result, original);
});

test("未知 provider 天气代码不生成覆盖字段，已知降雨映射按目标版本生成", () => {
    assert.deepEqual(Weather.ConvertWeatherCodeField("PROVIDER_FUTURE_VALUE", "v2", "flatbuffer"), {});
    assert.deepEqual(Weather.ConvertWeatherCodeField("PROVIDER_FUTURE_VALUE", "v3", "flatbuffer"), {});
    assert.deepEqual(Weather.ConvertWeatherCodeField("中雨", "v3", "json"), { conditionCode: "RAIN" });
    assert.deepEqual(Weather.ConvertWeatherCodeField("中雨", "v2", "flatbuffer"), { conditionCode: "RAIN" });
    assert.deepEqual(Weather.ConvertWeatherCodeField("中雨", "v3", "flatbuffer"), { conditionCode: ["RAIN"] });

    const apple = [{ forecastStart: BASE_TIME, conditionCode: "CLOUDY" }];
    const provider = [{ forecastStart: BASE_TIME, ...Weather.ConvertWeatherCodeField("PROVIDER_FUTURE_VALUE", "v2", "flatbuffer") }];
    Weather.mergeForecast(apple, provider);
    assert.equal(apple[0].conditionCode, "CLOUDY");
});

test("降水量按目标版本生成标量或完整范围", () => {
    assert.equal(Weather.ConvertPrecipitationAmount(1.25, "v3", "json"), 1.25);
    assert.equal(Weather.ConvertPrecipitationAmount(1.25, "v2", "flatbuffer"), 1.25);
    assert.deepEqual(Weather.ConvertPrecipitationAmount(1.25, "v3", "flatbuffer"), { expected: 1.25, minimum: 1.25, maximum: 1.25 });
    assert.deepEqual(Weather.ConvertPrecipitationAmount(0, "v3", "flatbuffer"), { expected: 0, minimum: 0, maximum: 0 });
    assert.equal(Weather.ConvertPrecipitationAmount(undefined, "v3", "flatbuffer"), undefined);
    assert.ok(Number.isNaN(Weather.ConvertPrecipitationAmount(Number.NaN, "v3", "flatbuffer")));
    assert.equal(Weather.ConvertPrecipitationAmount(Number.POSITIVE_INFINITY, "v3", "flatbuffer"), Number.POSITIVE_INFINITY);
});

function makeNextHour(description, precipitationIntensity = 1) {
    const minutes = Array.from({ length: 3 }, (_, index) => ({
        precipitationChance: 100,
        precipitationIntensity,
        startTime: BASE_TIME + index * 60,
    }));
    const normalized = ForecastNextHour.Minute(minutes, description);
    const summaries = ForecastNextHour.Summary(normalized, "v2", "flatbuffer");
    return { conditions: ForecastNextHour.Condition(summaries, "v2"), summaries };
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
