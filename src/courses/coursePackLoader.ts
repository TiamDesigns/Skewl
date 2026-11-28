import type { CoursePackManifest, CoursePackPlugin } from './coursePackTypes';
import { ensureHostBridge } from './hostBridge';

export function mountCoursePackStyles(courseId: string, cssText?: string): void {
  if (typeof document === 'undefined') return;
  const selector = `style[data-skewl-course-css="${courseId}"]`;
  const existing = document.head.querySelector(selector);
  if (!cssText) {
    existing?.remove();
    return;
  }
  const styleEl = existing ?? document.createElement('style');
  styleEl.setAttribute('data-skewl-course-css', courseId);
  styleEl.textContent = cssText;
  if (!existing) {
    document.head.appendChild(styleEl);
  }
}

export function unloadCoursePackStyles(courseId: string): void {
  if (typeof document === 'undefined') return;
  const existing = document.head.querySelector(`style[data-skewl-course-css="${courseId}"]`);
  existing?.remove();
}

export function evaluateCoursePack(manifest: CoursePackManifest, code: string): CoursePackPlugin {
  ensureHostBridge();

  const runner = new Function(
    `${code}\nreturn typeof __skewlCourseExport !== 'undefined' ? (__skewlCourseExport && __skewlCourseExport.default ? __skewlCourseExport.default : __skewlCourseExport) : null;`,
  );
  const rawPlugin = runner() as CoursePackPlugin | null | undefined;

  if (
    !rawPlugin ||
    typeof rawPlugin !== 'object' ||
    typeof rawPlugin.id !== 'string' ||
    !Array.isArray(rawPlugin.modules) ||
    typeof rawPlugin.renderPractice !== 'function'
  ) {
    throw new Error(`Course pack "${manifest.id}" did not export a valid Skewl course plugin.`);
  }

  mountCoursePackStyles(rawPlugin.id, rawPlugin.__css);

  return {
    ...rawPlugin,
    manifest: {
      ...rawPlugin.manifest,
      ...manifest,
    },
  };
}
