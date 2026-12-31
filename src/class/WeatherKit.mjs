import { FlatBufferRootProcessor } from "@nsnanocat/flatbuffer-root";
import { WK2, WK3 } from "@nsringo/weatherkit";
import database from "../function/database.mjs";

function createProcessor(name, model) {
    // 保留占位槽的物理顺序，仅注册有定义的产品。
    const roots = model.Schema.tables.Weather.filter(field => field.type !== "ReservedProduct");
    return new FlatBufferRootProcessor({
        name,
        rootClass: model.Weather,
        configurableRootNames: database.WeatherKit.Settings.DataSets,
        codecs: Object.fromEntries(
            roots.map(({ name, type }) => [
                name,
                {
                    tableClass: model[type],
                    decode: table => model.Codec.decode(type, table, { uuidStrings: true }),
                    encode: (builder, data) => model.Codec.encode(type, builder, data),
                },
            ]),
        ),
    });
}

const wk2 = createProcessor("WeatherKit2", WK2);
const wk3 = createProcessor("WeatherKit3", WK3);

export default class WeatherKit {
    static getProcessor(version) {
        switch (version) {
            case "v2":
                return wk2;
            case "v3":
                return wk3;
            default:
                throw new RangeError(`Unsupported WeatherKit version: ${version}`);
        }
    }
}
