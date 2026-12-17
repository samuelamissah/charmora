/**
 * Type shim for the browser build of Mammoth.
 *
 * Mammoth ships types for its Node entry point only; the browser bundle
 * (`mammoth/mammoth.browser`) has no bundled declarations. We declare just the
 * small surface Doc2Voice relies on.
 */
declare module "mammoth/mammoth.browser" {
  export interface MammothMessage {
    type: string;
    message: string;
  }

  export interface MammothResult {
    value: string;
    messages: MammothMessage[];
  }

  export interface MammothInput {
    arrayBuffer: ArrayBuffer;
  }

  export function convertToHtml(input: MammothInput): Promise<MammothResult>;
  export function extractRawText(input: MammothInput): Promise<MammothResult>;
  export function convertToMarkdown(input: MammothInput): Promise<MammothResult>;
}
