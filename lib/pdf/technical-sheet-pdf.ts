import { jsPDF } from 'jspdf';
import fs from 'fs';
import path from 'path';

export async function generateTechnicalSheetPdf(params: {
  sheetContent: string;
  moduleTitle: string;
  courseTitle: string;
  stats: {
    totalLessons: number;
    transcribedLessons: number;
    totalDuration: number;
  };
}): Promise<Buffer> {
  const { sheetContent, moduleTitle, courseTitle, stats } = params;

  const pdf = new jsPDF('p', 'mm', 'a4');
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const marginLeft = 15;
  const marginRight = 15;
  const marginTop = 60;
  const marginBottom = 30;
  const contentWidth = pageWidth - marginLeft - marginRight;

  // Load letterhead image as base64 from filesystem (server-side)
  const letterheadPath = path.join(process.cwd(), 'public/sheet/hoja_membretada.png');
  const letterheadBuffer = fs.readFileSync(letterheadPath);
  const letterheadBase64 = `data:image/png;base64,${letterheadBuffer.toString('base64')}`;

  const addLetterhead = () => {
    pdf.addImage(letterheadBase64, 'PNG', 0, 0, pageWidth, pageHeight);
  };

  // Apply letterhead on first page
  addLetterhead();

  let y = marginTop;

  const addNewPageIfNeeded = (neededHeight: number) => {
    if (y + neededHeight > pageHeight - marginBottom) {
      pdf.addPage();
      addLetterhead();
      y = marginTop;
    }
  };

  // Helper to strip inline markdown markers (jsPDF doesn't support inline bold/italic)
  const cleanInline = (text: string) =>
    text
      .replace(/\*\*(.+?)\*\*/g, '$1')
      .replace(/\*(.+?)\*/g, '$1')
      .replace(/__(.+?)__/g, '$1')
      .replace(/_(.+?)_/g, '$1');

  // --- Header section ---

  // Title: moduleTitle
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(20);
  pdf.setTextColor(0x1e, 0x1e, 0x1e);
  const titleLines = pdf.splitTextToSize(moduleTitle, contentWidth) as string[];
  addNewPageIfNeeded(titleLines.length * 9 + 4);
  pdf.text(titleLines, marginLeft, y);
  y += titleLines.length * 9 + 4;

  // Subtitle: courseTitle
  pdf.setFont('helvetica', 'italic');
  pdf.setFontSize(12);
  pdf.setTextColor(0x66, 0x66, 0x66);
  const subtitleLines = pdf.splitTextToSize(courseTitle, contentWidth) as string[];
  addNewPageIfNeeded(subtitleLines.length * 6 + 3);
  pdf.text(subtitleLines, marginLeft, y);
  y += subtitleLines.length * 6 + 3;

  // Stats bar
  const statsText = `${stats.totalLessons} lecciones | ${stats.transcribedLessons} transcritas | ${stats.totalDuration} min total`;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.setTextColor(0x88, 0x88, 0x88);
  addNewPageIfNeeded(5 + 3);
  pdf.text(statsText, marginLeft, y);
  y += 5 + 3;

  // Separator line
  addNewPageIfNeeded(6);
  pdf.setDrawColor(200, 200, 200);
  pdf.line(marginLeft, y, pageWidth - marginRight, y);
  y += 6;

  // --- Markdown content ---
  const lines = sheetContent.split('\n');
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trimEnd();

    if (line.startsWith('### ')) {
      const text = cleanInline(line.slice(4));
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(13);
      pdf.setTextColor(0x1e, 0x1e, 0x1e);
      const wrapped = pdf.splitTextToSize(text, contentWidth) as string[];
      addNewPageIfNeeded(wrapped.length * 6 + 2 + 15);
      pdf.text(wrapped, marginLeft, y);
      y += wrapped.length * 6 + 2;
    } else if (line.startsWith('## ')) {
      const text = cleanInline(line.slice(3));
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(15);
      pdf.setTextColor(0x1e, 0x1e, 0x1e);
      const wrapped = pdf.splitTextToSize(text, contentWidth) as string[];
      addNewPageIfNeeded(wrapped.length * 7 + 2 + 15);
      pdf.text(wrapped, marginLeft, y);
      y += wrapped.length * 7 + 2;
    } else if (line.startsWith('# ')) {
      const text = cleanInline(line.slice(2));
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(18);
      pdf.setTextColor(0x1e, 0x1e, 0x1e);
      const wrapped = pdf.splitTextToSize(text, contentWidth) as string[];
      addNewPageIfNeeded(wrapped.length * 8 + 4 + 15);
      pdf.text(wrapped, marginLeft, y);
      y += wrapped.length * 8 + 4;
    } else if (/^[-*] /.test(line)) {
      const text = cleanInline(line.slice(2));
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(11);
      pdf.setTextColor(0x32, 0x32, 0x32);
      const bulletIndent = marginLeft + 4;
      const bulletWidth = contentWidth - 4;
      const wrapped = pdf.splitTextToSize(`\u2022 ${text}`, bulletWidth) as string[];
      addNewPageIfNeeded(wrapped.length * 5.5 + 2);
      pdf.text(wrapped, bulletIndent, y);
      y += wrapped.length * 5.5 + 2;
    } else if (/^\d+\. /.test(line)) {
      const num = line.match(/^(\d+)\./)?.[1] ?? '';
      const text = cleanInline(line.replace(/^\d+\. /, ''));
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(11);
      pdf.setTextColor(0x32, 0x32, 0x32);
      const bulletIndent = marginLeft + 4;
      const bulletWidth = contentWidth - 4;
      const wrapped = pdf.splitTextToSize(`${num}. ${text}`, bulletWidth) as string[];
      addNewPageIfNeeded(wrapped.length * 5.5 + 2);
      pdf.text(wrapped, bulletIndent, y);
      y += wrapped.length * 5.5 + 2;
    } else if (line.trim() === '') {
      y += 2.5;
    } else {
      const text = cleanInline(line);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(11);
      pdf.setTextColor(0x32, 0x32, 0x32);
      const wrapped = pdf.splitTextToSize(text, contentWidth) as string[];
      addNewPageIfNeeded(wrapped.length * 5.5 + 2);
      pdf.text(wrapped, marginLeft, y);
      y += wrapped.length * 5.5 + 2;
    }

    i++;
  }

  // Return as Buffer
  const arrayBuffer = pdf.output('arraybuffer');
  return Buffer.from(arrayBuffer);
}
