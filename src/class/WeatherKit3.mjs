import { FlatBufferRootProcessor } from "@nsnanocat/flatbuffer-root";
import { WK3 } from "@nsringo/weatherkit";

// 产品边界保留未知/未来根产品的原始 arena；表布局与枚举处理由协议包统一提供，所有已注册 WK3 产品共享。
// Product boundaries preserve opaque/future roots. Table layout and enum handling live
// in the protocol package and are shared by every registered WK3 product.
const roots = WK3.Schema.tables.Weather;
const INTEGER_TYPES = new Set(["byte", "ubyte", "short", "ushort", "int", "uint"]);

/**
 * 在进入 WK3 Codec 编码前，将提供方（如 ColorfulClouds / QWeather）产出的 WK2 兼容字段结构规范化为 WK3 schema 形态。
 * 仅转换标量枚举到枚举向量、标量降水量到 PrecipitationRange 以及有限小数取整；不截断越界整数，保留协议层的越界拒绝语义。
 * Normalize WK2-shaped provider fields into WK3 schema shapes before encoding without clamping out-of-range integers.
 * @param {string} type - WK3 表名称。
 * @param {unknown} data - 待规范化的表数据对象。
 * @param {typeof WK3.Schema} [schema=WK3.Schema] - WK3 协议 schema 定义。
 * @returns {unknown} 规范化后的数据对象。
 */
export function normalizeWK3Table(type, data, schema = WK3.Schema) {
    if (!data || typeof data !== "object" || Array.isArray(data)) return data;
    const fields = schema?.tables?.[type];
    if (!fields) return data;
    const tables = schema.tables;
    const enums = schema.enums ?? {};
    const normalized = { ...data };
    for (const field of fields) {
        let value = normalized[field.name];
        if (value == null) continue;
        if (field.vector && !Array.isArray(value) && enums[field.type] && typeof value === "string") {
            value = [value];
        } else if (!field.vector && field.type === "PrecipitationRange" && typeof value === "number" && Number.isFinite(value)) {
            value = value > 0 ? { expected: value, minimum: value, maximum: value } : {};
        }
        if (field.vector) {
            if (Array.isArray(value)) {
                if (tables[field.type]) {
                    value = value.map(item => normalizeWK3Table(field.type, item, schema));
                } else if (!enums[field.type] && INTEGER_TYPES.has(field.type)) {
                    value = value.map(item => (typeof item === "number" && Number.isFinite(item) && !Number.isInteger(item) ? Math.round(item) : item));
                }
            }
        } else if (tables[field.type]) {
            value = normalizeWK3Table(field.type, value, schema);
        } else if (!enums[field.type] && INTEGER_TYPES.has(field.type) && typeof value === "number" && Number.isFinite(value) && !Number.isInteger(value)) {
            value = Math.round(value);
        }
        normalized[field.name] = value;
    }
    return normalized;
}

/**
 * 使用 Weather 根模型和协议包 Codec 配置通用根表处理器。
 * Configure the generic root-table processor with the Weather model and the protocol package codec.
 */
const WeatherKit3 = new FlatBufferRootProcessor({
    name: "WeatherKit3",
    rootClass: WK3.Weather,
    configurableRootNames: roots.map(field => field.name),
    codecs: Object.fromEntries(
        roots.map(({ name, type }) => [
            name,
            {
                tableClass: WK3[type],
                decode: table => WK3.Codec.decode(type, table, { uuidStrings: true }),
                encode: (builder, data) => WK3.Codec.encode(type, builder, normalizeWK3Table(type, data)),
            },
        ]),
    ),
});
export default WeatherKit3;
