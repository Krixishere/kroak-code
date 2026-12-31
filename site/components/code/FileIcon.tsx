import { IconFileCode, IconFileCss, IconFileCsv, IconFileDoc, IconFilePdf, IconFilePpt, IconFileXls, IconFileHtml, IconFileImage, IconFileJs, IconFileJson, IconFileJsx, IconFileMd, IconFilePy, IconFileSvg, IconFileTerminal, IconFileText, IconFileTsx, type Icon } from "@/components/keyline";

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
  rtf: IconFileText,
  log: IconFileText,
  pdf: IconFilePdf,
  doc: IconFileDoc,
  docx: IconFileDoc,
  odt: IconFileDoc,
  xls: IconFileXls,
  xlsx: IconFileXls,
  xlsm: IconFileXls,
  ods: IconFileXls,
  csv: IconFileCsv,
  tsv: IconFileCsv,
  ppt: IconFilePpt,
  pptx: IconFilePpt,
  odp: IconFilePpt,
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
