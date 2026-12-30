import { IconFileCode, IconFileCss, IconFileHtml, IconFileImage, IconFileJs, IconFileJson, IconFileJsx, IconFileMd, IconFilePy, IconFileSvg, IconFileTerminal, IconFileText, IconFileTsx, type Icon } from "@/components/keyline";

const KINDS: Record<string, Icon> = {
  html: IconFileHtml,
  htm: IconFileHtml,
  css: IconFileCss,
  js: IconFileJs,
  mjs: IconFileJs,
  cjs: IconFileJs,
  scss: IconFileCss,
  jsonc: IconFileJson,
  jsx: IconFileJsx,
  tsx: IconFileTsx,
  json: IconFileJson,
  md: IconFileMd,
  svg: IconFileSvg,
  py: IconFilePy,
  sh: IconFileTerminal,
  txt: IconFileText,
  png: IconFileImage,
  jpg: IconFileImage,
  jpeg: IconFileImage,
  gif: IconFileImage,
  webp: IconFileImage,
};

/** The sheet of paper that says what is in the file. */
export default function FileIcon({ path, size = 16 }: { path: string; size?: number }) {
  const Kind = KINDS[path.split(".").pop()!.toLowerCase()] ?? IconFileCode;
  return <Kind size={size} strokeWidth={1.75} />;
}
