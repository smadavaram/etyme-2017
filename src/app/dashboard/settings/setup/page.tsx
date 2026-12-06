import { SetupChecklist } from './checklist'
import { FounderCourseNote } from './founder-course-note'

/** The setup checklist, opened at the first item still owed. Each item also has its own address: `[item]/page.tsx`. */
export default function SetupChecklistPage() {
  return (
    <>
      <FounderCourseNote />
      <SetupChecklist />
    </>
  )
}
