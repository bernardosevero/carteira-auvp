import { ClassList } from "@/features/classes/class-list";
import { listClasses, listTagLimits, listTagValues } from "@/features/classes/queries";
import { TagLimitList } from "@/features/classes/tag-limit-list";

export default async function ClassesPage() {
  const [classes, limits, values] = await Promise.all([
    listClasses(),
    listTagLimits(),
    listTagValues(),
  ]);
  return (
    <div className="flex flex-col gap-8">
      <ClassList classes={classes} />
      <TagLimitList limits={limits} values={values} />
    </div>
  );
}
