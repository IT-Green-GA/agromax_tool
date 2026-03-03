import { vectorsClient } from '@/lib/supabase/vectors-client';

/**
 * Uploads a PDF buffer to the 'fichas_tecnicas' bucket in Supabase Storage
 * (Vectores instance) and returns the public URL.
 */
export async function uploadTechnicalSheetPdf(params: {
  moduleId: string;
  pdfBuffer: Buffer;
}): Promise<string> {
  const { moduleId, pdfBuffer } = params;
  const filePath = `${moduleId}.pdf`;

  const { error } = await vectorsClient.storage
    .from('fichas_tecnicas')
    .upload(filePath, pdfBuffer, {
      contentType: 'application/pdf',
      upsert: true,
    });

  if (error) {
    throw new Error(
      `Error uploading technical sheet PDF for module "${moduleId}": ${error.message}`
    );
  }

  const publicUrl = `${process.env.NEXT_PUBLIC_SUPABASE_URL_VECTORES}/storage/v1/object/public/fichas_tecnicas/${moduleId}.pdf`;

  return publicUrl;
}

/**
 * Uploads a PDF buffer to the 'fichas_tecnicas' bucket in Supabase Storage
 * (Vectores instance) for a course and returns the public URL.
 */
export async function uploadCourseTechnicalSheetPdf(params: {
  courseId: string;
  pdfBuffer: Buffer;
}): Promise<string> {
  const { courseId, pdfBuffer } = params;
  const filePath = `course_${courseId}.pdf`;

  const { error } = await vectorsClient.storage
    .from('fichas_tecnicas')
    .upload(filePath, pdfBuffer, {
      contentType: 'application/pdf',
      upsert: true,
    });

  if (error) {
    throw new Error(
      `Error uploading course technical sheet PDF for course "${courseId}": ${error.message}`
    );
  }

  const publicUrl = `${process.env.NEXT_PUBLIC_SUPABASE_URL_VECTORES}/storage/v1/object/public/fichas_tecnicas/course_${courseId}.pdf`;

  return publicUrl;
}

/**
 * Deletes the PDF for a given module from the 'fichas_tecnicas' bucket.
 * Does not throw if the file does not exist.
 */
export async function deleteTechnicalSheetPdf(moduleId: string): Promise<void> {
  const filePath = `${moduleId}.pdf`;

  await vectorsClient.storage
    .from('fichas_tecnicas')
    .remove([filePath]);

  // Intentionally not throwing on error — file may not exist
}
