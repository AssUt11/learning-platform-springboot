import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";

const root = fileURLToPath(new URL("../../", import.meta.url));
const apply = process.argv.includes("--apply");
const batchKey = "graph-knowledge-coverage-20261130";
const manifest = JSON.parse(await readFile(join(root, "database", batchKey + ".json"), "utf8"));
const application = await readFile(join(root, "backend/src/main/resources/application.yml"), "utf8");
const setting = (name, fallback = "") =>
  process.env[name] ?? new RegExp("\\$\\{" + name + ":([^}]*)\\}").exec(application)?.[1] ?? fallback;
const jdbc = new URL(setting("DB_URL").replace(/^jdbc:/, ""));
const db = await mysql.createConnection({
  host: jdbc.hostname,
  port: Number(jdbc.port || 3306),
  database: jdbc.pathname.slice(1),
  user: setting("DB_USERNAME", "root"),
  password: setting("DB_PASSWORD"),
  charset: "utf8mb4"
});
const sql = async (statement, values = []) => (await db.execute(statement, values))[0];
const scope = (...names) => JSON.stringify(names.map(name => name.trim().normalize("NFC").toLowerCase()));
const topicKey = (group, topic) => scope(group.category, group.direction, topic);
const manifestTopics = new Set();
const lockName = "learning_platform_catalog_graph_coverage";

function lessonBody(lesson) {
  const sections = [
    "# " + lesson.title,
    "## 核心讲解\n" + lesson.explanation,
    "## 案例\n" + lesson.example,
    "## 自测\n" + lesson.question,
    "## 参考答案\n" + lesson.answer
  ];
  if (lesson.reference) sections.push("## 延伸阅读\n[" + lesson.reference.label + "](" + lesson.reference.url + ")");
  return sections.join("\n\n");
}

function validateManifest() {
  for (const group of manifest.groups) {
    for (const lesson of group.lessons || []) {
      const fields = ["title", "explanation", "example", "question", "answer"];
      if (fields.some(name => !lesson[name]?.trim())) throw Error("课时内容不完整：" + lesson.title);
    }
    for (const item of [...(group.lessons || []), ...(group.links || [])]) {
      if (!item.topics?.length) throw Error("课时缺少知识点配置：" + (item.title || item.lesson));
      for (const topic of item.topics) {
        const key = topicKey(group, topic);
        if (!topic.trim() || manifestTopics.has(key)) throw Error("知识点配置为空或重复：" + key);
        manifestTopics.add(key);
      }
    }
  }
}

async function readCoverage() {
  const rows = await sql(
    "select r.id resourceId,c.id courseId,r.title course,coalesce(cat.name,r.subject) category," +
    " coalesce(d.name,r.subject) direction,r.type,l.id lessonId,l.title lesson,l.lesson_type lessonType," +
    " count(a.id) assetCount,sum(case when a.transcoding_status='ready' and" +
    " (case when l.lesson_type in ('article','exercise') then trim(coalesce(a.content_text,''))<>''" +
    " else trim(coalesce(a.file_url,''))<>'' end) then 1 else 0 end) readyCount" +
    " from resources r join courses c on c.legacy_resource_id=r.id" +
    " join course_chapters ch on ch.course_id=c.id join course_lessons l on l.chapter_id=ch.id" +
    " left join categories cat on cat.id=r.category_id left join directions d on d.id=r.direction_id" +
    " left join lesson_assets a on a.lesson_id=l.id and a.status=1 and a.asset_type=l.lesson_type" +
    " where r.status=1 and r.review_status='approved' and r.lifecycle_status='active'" +
    " and ch.status='published' and l.status='published'" +
    " group by r.id,c.id,r.title,cat.name,r.subject,d.name,r.type,l.id,l.title,l.lesson_type order by r.id,l.id"
  );
  const byResource = new Map();
  for (const row of rows) {
    if (!byResource.has(row.resourceId)) byResource.set(row.resourceId, { ...row, lessons: [] });
    byResource.get(row.resourceId).lessons.push(row);
  }
  const courses = [...byResource.values()].filter(course =>
    course.lessons.every(lesson => Number(lesson.readyCount) === 1 &&
      (lesson.lessonType !== "video" || Number(lesson.assetCount) === 1)) &&
    (course.type !== "video" || course.lessons.some(lesson => lesson.lessonType === "video"))
  );
  const lessonIds = new Set();
  const covered = new Set();
  for (const course of courses) {
    for (const lesson of course.lessons) {
      lessonIds.add(lesson.lessonId);
      covered.add(topicKey(course, lesson.lesson));
    }
  }
  for (const link of await sql("select lesson_id lessonId,category_name category,direction_name direction,topic_title topic from lesson_knowledge_topics")) {
    if (lessonIds.has(link.lessonId)) covered.add(topicKey(link, link.topic));
  }
  return { courses, covered };
}

async function prepareImport() {
  const { courses, covered } = await readCoverage();
  const plan = [];
  for (const group of manifest.groups) {
    const actions = [...(group.links || []), ...(group.lessons || [])]
      .map(item => ({ ...item, topics: item.topics.filter(topic => !covered.has(topicKey(group, topic))) }))
      .filter(item => item.topics.length);
    if (!actions.length) continue;
    const matching = courses.filter(row =>
      scope(row.category, row.direction, row.course) === scope(group.category, group.direction, group.course));
    if (matching.length > 1) throw Error("存在多门同名课程：" + group.course);
    const course = matching[0];
    if (!course) {
      const existing = await sql("select id from resources where title=?", [group.course]);
      if (existing.length || !group.description) throw Error("指定课程未处于可学习状态：" + group.course);
    }
    for (const action of actions) {
      const matches = (course?.lessons || []).filter(lesson => lesson.lesson === (action.lesson || action.title));
      if (matches.length > 1 || (action.lesson && !matches.length)) {
        throw Error("无法唯一定位已发布课时：" + (action.lesson || action.title));
      }
      action.lessonId = matches[0]?.lessonId;
    }
    plan.push({ group, course, actions });
  }
  return plan;
}

async function teacherForNewCourses() {
  const configured = Number(process.env.CATALOG_SEED_TEACHER_ID || 0);
  if (configured) {
    const teachers = await sql("select id from users where id=? and role='teacher'", [configured]);
    if (teachers.length === 1) return teachers[0].id;
    throw Error("CATALOG_SEED_TEACHER_ID 未指向教师账号");
  }
  const { packKey } = JSON.parse(await readFile(join(root, "backend/src/main/resources/catalog/foundation-courses.json"), "utf8"));
  const owners = await sql(
    "select distinct u.id from catalog_content_seeds s join resources r on r.id=s.resource_id" +
    " join users u on u.id=r.teacher_id and u.role='teacher' where s.seed_key like concat(?, '/%')",
    [packKey]
  );
  if (owners.length === 1) return owners[0].id;
  const teachers = await sql("select id from users where role='teacher'");
  if (teachers.length === 1) return teachers[0].id;
  throw Error("请用 CATALOG_SEED_TEACHER_ID 指定新增课程的归属教师");
}

async function createCourse(group, teacher) {
  const [category] = await sql("select id from categories where name=? and status=1", [group.category]);
  if (!category) throw Error("课程大类不可用：" + group.category);
  const [existing] = await sql("select id,status from directions where category_id=? and name=?", [category.id, group.direction]);
  if (existing && Number(existing.status) !== 1) throw Error("课程方向已停用：" + group.direction);
  const directionId = existing?.id ?? (await sql(
    "insert into directions(category_id,name,description,sort_order,status) values(?,?,?,100,1)",
    [category.id, group.direction, group.description]
  )).insertId;
  await sql("insert ignore into subject_categories(name,description) values(?,?)", [group.direction, group.description]);
  const { insertId: resourceId } = await sql(
    "insert into resources(teacher_id,category_id,direction_id,title,subject,type,level,description,content," +
    " estimated_minutes,learner_count,status,review_status) values(?,?,?,?,?,'material','入门',?,?,0,0,0,'pending')",
    [teacher, category.id, directionId, group.course, group.direction, group.description, group.description]
  );
  const { insertId: courseId } = await sql(
    "insert into courses(legacy_resource_id,teacher_id,title,subject,description) values(?,?,?,?,?)",
    [resourceId, teacher, group.course, group.direction, group.description]
  );
  await sql("update resources set course_id=? where id=?", [courseId, resourceId]);
  await sql("insert into course_learning_stages(resource_id,stage_code) values(?,'foundation')", [resourceId]);
  await sql("insert into catalog_content_seeds(seed_key,resource_id) values(?,?)", [batchKey + "/" + group.direction, resourceId]);
  await sql(
    "insert into course_chapters(course_id,title,description,sort_order,status) values(?,?,?,1,'published')",
    [courseId, group.direction + "基础与案例", group.description]
  );
  return { resourceId, courseId };
}

async function applyCourse(entry, teacher) {
  const { group, actions } = entry;
  const course = entry.course || await createCourse(group, teacher);
  const { resourceId, courseId } = course;
  const result = { course: group.course, resourceId, newCourse: !entry.course, lessons: [], mappings: [] };
  if (entry.course) {
    const active = await sql(
      "select id from resources where id=? and status=1 and review_status='approved' and lifecycle_status='active' for update",
      [resourceId]
    );
    if (!active.length) throw Error("课程状态已变化：" + group.course);
  }
  if (actions.some(action => !action.lessonId)) {
    const chapters = await sql(
      "select id,sort_order sortOrder from course_chapters where course_id=? and status='published' order by sort_order,id",
      [courseId]
    );
    const chapter = group.chapter ? chapters.find(row => row.sortOrder === group.chapter) : chapters[0];
    if (!chapter) throw Error("找不到指定的已发布章节：" + group.course);
    const [last] = await sql("select coalesce(max(sort_order),0) lastOrder from course_lessons where chapter_id=?", [chapter.id]);
    let order = last.lastOrder;
    for (const action of actions.filter(item => !item.lessonId)) {
      const { insertId: lessonId } = await sql(
        "insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status)" +
        " values(?,?,'article',360,1,?,'published')",
        [chapter.id, action.title, ++order]
      );
      await sql("insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(?,'article',?,'ready',1)",
        [lessonId, lessonBody(action)]);
      action.lessonId = lessonId;
      result.lessons.push({ lessonId, title: action.title });
    }
    await sql(
      "update resources set estimated_minutes=(select ceil(sum(l.duration_seconds)/60.0) from course_lessons l" +
      " join course_chapters ch on ch.id=l.chapter_id where ch.course_id=? and ch.status='published' and l.status='published') where id=?",
      [courseId, resourceId]
    );
  }
  for (const action of actions) {
    for (const topic of action.topics) {
      await sql("insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(?,?,?,?)",
        [action.lessonId, group.category, group.direction, topic]);
      result.mappings.push({ lessonId: action.lessonId, topic });
    }
  }
  if (!entry.course) {
    await sql(
      "update resources set status=1,review_status='approved',review_feedback='知识图谱覆盖补充图文课',reviewed_at=current_timestamp where id=?",
      [resourceId]
    );
  }
  return result;
}

let locked = false;
let transaction = false;
try {
  validateManifest();
  if (apply) {
    const [lock] = await sql("select get_lock(?, 5) locked", [lockName]);
    if (!lock.locked) throw Error("另一项课程覆盖导入正在运行");
    locked = true;
    await db.beginTransaction();
    transaction = true;
  }
  const plan = await prepareImport();
  const summary = {
    database: jdbc.pathname.slice(1),
    apply,
    plannedCourses: plan.filter(entry => !entry.course).length,
    plannedLessons: plan.flatMap(entry => entry.actions).filter(action => !action.lessonId).length,
    plannedMappings: plan.flatMap(entry => entry.actions).reduce((sum, action) => sum + action.topics.length, 0)
  };
  const teacher = summary.plannedCourses ? await teacherForNewCourses() : null;
  if (!apply || !plan.length) {
    console.log(JSON.stringify({ ...summary, teacher, courses: plan.map(entry => entry.group.course) }, null, 2));
  } else {
    const stamp = new Date().toISOString().replace(/[^0-9]/g, "");
    const audit = join(root, ".runtime", batchKey + "-" + stamp + ".json");
    await mkdir(join(root, ".runtime"), { recursive: true });
    const before = [];
    for (const { course } of plan) if (course) {
      const [row] = await sql("select id,title,estimated_minutes estimatedMinutes from resources where id=?", [course.resourceId]);
      before.push(row);
    }
    const changes = [];
    for (const entry of plan) changes.push(await applyCourse(entry, teacher));
    const { covered } = await readCoverage();
    if ([...manifestTopics].some(key => !covered.has(key))) throw Error("导入结果仍有未覆盖的知识点");
    await writeFile(audit, JSON.stringify({ ...summary, teacher, before, changes }, null, 2));
    await db.commit();
    transaction = false;
    console.log(JSON.stringify({ ...summary, teacher, audit }, null, 2));
  }
} finally {
  if (transaction) await db.rollback();
  if (locked) await sql("select release_lock(?)", [lockName]);
  await db.end();
}
