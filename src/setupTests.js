// jsdom (used by the CRA test runner) lacks these browser APIs; Node has
// them, so the link compression code can be tested as it runs in browsers
//
import { TextEncoder, TextDecoder } from "util";
import { CompressionStream, DecompressionStream } from "stream/web";

Object.assign(global, {
  TextEncoder,
  TextDecoder,
  CompressionStream,
  DecompressionStream,
});
