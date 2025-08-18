import {
  type Alignment,
  type Border,
  type DataRow,
  ntoa,
  type SheetOptions,
  type Styles,
  WorkBook,
  WorkSheet,
} from 'sheetex';
import removeMd from 'remove-markdown';

export function getStringDisplayWidth(str: string | number, maxWidth: number) {
  const isFullwidth = /[\u{4E00}-\u{9FFF}\u{3040}-\u{30FF}\u{FF00}-\u{FFEF}]/u;
  const isEmoji = /[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;

  let width = 0;
  str = String(str);
  for (const char of str) {
    if (char.charCodeAt(0) < 128) {
      width += 1;
    } else if (isFullwidth.test(char) || isEmoji.test(char)) {
      width += 2;
    } else {
      width += 2; // 其他 Unicode 字符默认按 2
    }
    if (width > maxWidth) {
      return maxWidth;
    }
  }
  return width;
}

export function markdownTableCompatible(str: string) {
  str = str.trim();
  return (str[0] === '|' ? '' : '|') + str + (str[str.length - 1] === '|' ? '' : '|');
}

function usefulStyle(markdown: string) {
  if (
    (markdown.startsWith('**') && markdown.endsWith('**')) ||
    (markdown.startsWith('__') && markdown.endsWith('__'))
  ) {
    return {
      markdown: markdown.slice(2, -2),
      style: 'b',
    };
  }
  if ((markdown.startsWith('*') && markdown.endsWith('*')) || (markdown.startsWith('_') && markdown.endsWith('_'))) {
    return {
      markdown: markdown.slice(1, -1),
      style: 'i',
    };
  }
  if (markdown.startsWith('~~') && markdown.endsWith('~~')) {
    return {
      markdown: markdown.slice(2, -2),
      style: 'strike',
    };
  }
  return {
    markdown: markdown,
    style: 'none',
  };
}

export function markdownToValueWithStyle(markdown: string) {
  const styles = { b: 0, i: 0, strikethrough: 0 };
  for (let i = 0; i < 3; i++) {
    const result = usefulStyle(markdown);
    if (result.style !== 'none') {
      styles[result.style] = 1;
    }
    markdown = result.markdown;
  }
  const styleId = styles.b + styles.i * 2 + styles.strikethrough * 4;
  return {
    value: removeMd(markdown),
    style: `style-${styleId}`,
  };
}

export function justWorkBook(caption: string, headers: string[] | null, data: DataRow[], colWidths: number[] = []) {
  const blocks = {
    origin: 'A1',
    data: [],
  };

  const options: SheetOptions = {};

  if (caption) {
    const titleRow = (headers || data[0] || ['']).map(() => ({ value: '', style: 'caption' }));
    options.mergeCells = [`A1:${ntoa(titleRow.length)}1`];
    options.rowHeights = [{ min: 1, size: 24 }];
    titleRow[0].value = caption;
    blocks.data.push(titleRow);
  }
  if (headers) {
    blocks.data.push(headers.map((v) => ({ value: v, style: 'header' })));
  }
  blocks.data.push(...data);

  if (colWidths && colWidths.length) {
    options.colWidths = [{ min: 1, size: colWidths }];
  }

  const alignment: Alignment = {
    horizontal: 'center',
    vertical: 'center',
    wrapText: true,
  };

  const border: Border = {
    style: 'thin',
    color: '000000',
  };

  const styles: Styles = {
    default: {
      font: {
        sz: 12,
      },
      alignment,
      border,
    },
    caption: {
      font: {
        b: true,
        sz: 18,
      },
      alignment,
      border,
    },
    header: {
      font: {
        b: true,
        sz: 12,
      },
      alignment,
      border,
    },
  };

  for (let i = 0; i <= 7; i++) {
    styles[`style-${i}`] = {
      font: {
        sz: 12,
        b: i % 2 === 1,
        i: Math.floor(i / 2) % 2 === 1,
        strike: i > 3,
      },
      alignment,
      border,
    };
  }

  const ws = new WorkSheet(caption.substring(0, 15), [blocks], styles, options);
  return new WorkBook([ws]);
}
