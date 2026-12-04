-- 课程目录补充种子（2026-11-17）
-- 12 门课程 / 36 章 / 72 课时，均为新增记录，不修改既有数据。

-- Java 语法入门与开发环境（foundation · 入门）
insert into resources(teacher_id,category_id,direction_id,title,subject,type,level,estimated_minutes,learner_count,status,review_status,reviewed_at,lifecycle_status,description,content) values(47,1,1,'Java 语法入门与开发环境','Java','video','入门',36,0,1,'approved',now(),'active','从 JDK 安装、程序结构到变量与流程控制，用可运行的小例子建立 Java 的第一层认知。','从 JDK 安装、程序结构到变量与流程控制，用可运行的小例子建立 Java 的第一层认知。

## 课程章节
1. Java 程序结构与运行机制
2. 变量、运算与类型转换
3. 流程控制与调试基础

## 学习建议

建议按章顺序学习，每章先看视频建立直观印象，再读图文讲义把概念与操作对齐，最后完成章末练习。遇到报错时先读错误信息，再定位到具体代码行，不要凭猜测反复改动。');
set @rid := last_insert_id();
insert into courses(legacy_resource_id,teacher_id,title,subject,description) values(@rid,47,'Java 语法入门与开发环境','Java','从 JDK 安装、程序结构到变量与流程控制，用可运行的小例子建立 Java 的第一层认知。');
set @cid := last_insert_id();
insert into course_learning_stages(resource_id,stage_code) values(@rid,'foundation');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第1章 · Java 程序结构与运行机制','能独立写出并运行一个 Java 类，说清楚源码到执行之间发生了什么。',1,'published');
set @ch1 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch1,'Java 程序结构与运行机制 · 讲解视频','video',311,1,1,'published');
set @v1 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v1,'video','/uploads/1779430126093-录制_2026_05_20_11_19_28_246.mp4','Java 程序结构与运行机制 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch1,'Java 程序结构与运行机制','article',300,1,2,'published');
set @a1 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a1,'article','## 学习目标

能独立写出并运行一个 Java 类，说清楚源码到执行之间发生了什么。

## 核心概念

1. JDK 是开发工具包，JRE 是运行环境，JVM 负责把字节码翻译成机器指令；三者是包含关系，装 JDK 就同时具备前两者。
2. 一个 Java 源文件以 .class 中的类为单位组织，public 类名必须与文件名一致，入口是签名为 public static void main(String[] args) 的方法。
3. javac 负责编译，把 .java 编译成平台无关的 .class 字节码；java 命令启动 JVM 加载并执行字节码，所以同一份 .class 能在不同系统上运行。
4. 包（package）解决类名冲突，目录结构与包名必须对应；没有包的类只能被同目录下的代码引用。

## 示例与操作

```
public class Hello {
    public static void main(String[] args) {
        String name = args.length > 0 ? args[0] : "同学";
        System.out.println("你好，" + name);
    }
}
# 编译与运行
javac Hello.java
java Hello 张三
```

## 常见误区

把 main 写成 public void main(...) 缺少 static，程序不会报编译错误但 JVM 找不到入口；类名与文件名大小写不一致时，在 Windows 上可能编译通过，换到 Linux 直接失败。

## 本章练习

写一个类，从命令行参数读取两个数字并输出它们的和；如果参数不足或不是数字，输出一句友好提示而不是让程序崩溃。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a1,'软件工程','Java','Java 程序结构');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第2章 · 变量、运算与类型转换','能为一个具体场景挑出合适的数据类型，并解释自动转换与强制转换的边界。',2,'published');
set @ch2 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch2,'变量、运算与类型转换 · 讲解视频','video',311,1,1,'published');
set @v2 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v2,'video','/uploads/1779430126093-录制_2026_05_20_11_19_28_246.mp4','变量、运算与类型转换 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch2,'变量、运算与类型转换','article',300,1,2,'published');
set @a2 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a2,'article','## 学习目标

能为一个具体场景挑出合适的数据类型，并解释自动转换与强制转换的边界。

## 核心概念

1. Java 是静态强类型语言，变量声明时必须确定类型，基本类型共八种：byte/short/int/long、float/double、char、boolean。
2. 整数默认 int，小数默认 double；给 long 赋值超过 int 范围的常量要加 L，float 要加 F，否则编译不通过。
3. 自动类型转换只发生在从小范围到大范围（int 转 long）；反向需要显式强转，会截断高位，可能得到完全错误的数值。
4. 浮点数用二进制表示，0.1 + 0.2 不等于 0.3，涉及金额计算应使用 BigDecimal 并指定舍入模式。

## 示例与操作

```
int total = 7;
int count = 2;
double average = (double) total / count;   // 先转换再除，避免整数相除丢精度
System.out.println(average);              // 3.5

long big = 3_000_000_000L;                // 超出 int 范围必须带 L
System.out.println(0.1 + 0.2);            // 0.30000000000000004
```

## 常见误区

两个 int 相除结果仍是 int，7/2 得到 3 而不是 3.5；把 long 强转成 int 时不检查范围，超过 21 亿会变成一个负数。

## 本章练习

给定总价 199.9 元和 3 件商品，分别用 double 与 BigDecimal 计算单价，比较两者的输出差异，并说明哪个适合真实结算。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a2,'软件工程','Java','变量与类型');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第3章 · 流程控制与调试基础','用分支和循环表达业务规则，并能在出错时用断点和日志定位问题。',3,'published');
set @ch3 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch3,'流程控制与调试基础 · 讲解视频','video',311,1,1,'published');
set @v3 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v3,'video','/uploads/1779430126093-录制_2026_05_20_11_19_28_246.mp4','流程控制与调试基础 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch3,'流程控制与调试基础','article',300,1,2,'published');
set @a3 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a3,'article','## 学习目标

用分支和循环表达业务规则，并能在出错时用断点和日志定位问题。

## 核心概念

1. if-else 适合区间判断，switch 适合离散取值；switch 每个分支记得 break，否则会继续执行下一个分支（穿透）。
2. for 适合已知次数，while 适合条件驱动，do-while 至少执行一次；循环必须有让条件趋近结束的语句，否则死循环。
3. break 跳出整个循环，continue 跳过本次进入下一次；嵌套循环里的 break 只影响最内层。
4. 调试优先用断点观察变量真实值，而不是在代码里到处补打印语句；System.out.println 只适合确认某行是否执行到。

## 示例与操作

```
for (int i = 1; i <= 100; i++) {
    if (i % 3 != 0) continue;      // 非 3 的倍数跳过
    if (i > 50) break;             // 超过 50 提前结束
    System.out.print(i + " ");
}
```

## 常见误区

for 循环里写成 i <= arr.length 会越界，正确是 i < arr.length；在循环内修改循环变量容易让边界判断失准。

## 本章练习

打印 1 到 100 之间所有能被 3 整除但不能被 5 整除的数，并统计个数；用断点观察最后一次循环时变量的值。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a3,'软件工程','Java','流程控制');

-- Java 集合框架与泛型（intermediate · 中级）
insert into resources(teacher_id,category_id,direction_id,title,subject,type,level,estimated_minutes,learner_count,status,review_status,reviewed_at,lifecycle_status,description,content) values(47,1,1,'Java 集合框架与泛型','Java','video','中级',36,0,1,'approved',now(),'active','在真实数据规模下选择合适的集合，用泛型把类型错误提前到编译期，并用 Stream 写出可读的处理链。','在真实数据规模下选择合适的集合，用泛型把类型错误提前到编译期，并用 Stream 写出可读的处理链。

## 课程章节
1. List、Set 与 Map 的选择
2. 泛型与类型安全
3. 迭代、Stream 与性能取舍

## 学习建议

建议按章顺序学习，每章先看视频建立直观印象，再读图文讲义把概念与操作对齐，最后完成章末练习。遇到报错时先读错误信息，再定位到具体代码行，不要凭猜测反复改动。');
set @rid := last_insert_id();
insert into courses(legacy_resource_id,teacher_id,title,subject,description) values(@rid,47,'Java 集合框架与泛型','Java','在真实数据规模下选择合适的集合，用泛型把类型错误提前到编译期，并用 Stream 写出可读的处理链。');
set @cid := last_insert_id();
insert into course_learning_stages(resource_id,stage_code) values(@rid,'intermediate');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第1章 · List、Set 与 Map 的选择','面对一组数据时，能根据是否需要有序、是否去重、是否按 key 查找，快速选定集合类型。',1,'published');
set @ch1 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch1,'List、Set 与 Map 的选择 · 讲解视频','video',311,1,1,'published');
set @v1 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v1,'video','/uploads/1779430545143-demo-video.mp4','List、Set 与 Map 的选择 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch1,'List、Set 与 Map 的选择','article',300,1,2,'published');
set @a1 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a1,'article','## 学习目标

面对一组数据时，能根据是否需要有序、是否去重、是否按 key 查找，快速选定集合类型。

## 核心概念

1. ArrayList 基于数组，随机访问快、中间插入慢；LinkedList 插入删除快但随机访问要逐个遍历，实际项目里 ArrayList 用得更多。
2. HashSet 去重且不保证顺序，底层依赖 hashCode 与 equals；LinkedHashSet 保留插入顺序，TreeSet 按比较器排序。
3. HashMap 按键查找平均 O(1)，不保证顺序；需要按插入顺序遍历用 LinkedHashMap，需要按 key 排序用 TreeMap。
4. HashMap 的 key 必须正确重写 hashCode 与 equals，否则两个内容相同的对象会被当成不同的键。

## 示例与操作

```
Map<String, Integer> counts = new HashMap<>();
for (String word : words) {
    counts.merge(word, 1, Integer::sum);
}
counts.forEach((word, count) -> System.out.println(word + "=" + count));
```

## 常见误区

既用自定义对象做 HashSet 元素、又只重写 equals 不重写 hashCode，会导致去重失效；在遍历 Map 的过程中直接 remove 会抛 ConcurrentModificationException，应使用 iterator.remove()。

## 本章练习

统计一段文本里每个单词出现的次数，输出出现次数最多的前三个单词，并保证次数相同时按单词字典序排列。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a1,'软件工程','Java','集合框架');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第2章 · 泛型与类型安全','理解泛型为什么能消除强制转换，并能在方法签名里正确使用通配符。',2,'published');
set @ch2 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch2,'泛型与类型安全 · 讲解视频','video',311,1,1,'published');
set @v2 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v2,'video','/uploads/1779430545143-demo-video.mp4','泛型与类型安全 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch2,'泛型与类型安全','article',300,1,2,'published');
set @a2 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a2,'article','## 学习目标

理解泛型为什么能消除强制转换，并能在方法签名里正确使用通配符。

## 核心概念

1. 泛型把类型参数化，List<String> 在编译期就限制了元素类型，取出时不需要强转，错误在编译阶段暴露。
2. 泛型在运行期会被擦除，因此不能 new T()、不能 new T[]，也不能对泛型类型使用 instanceof。
3. 上界通配符 ? extends T 适合只读场景，下界通配符 ? super T 适合写入场景，这就是 PECS 原则（Producer Extends, Consumer Super）。
4. 静态方法要声明自己的类型参数，写在返回值前：public static <T> T first(List<T> list)。

## 示例与操作

```
public static double sum(List<? extends Number> values) {
    double total = 0;
    for (Number value : values) total += value.doubleValue();
    return total;
}
// 既能传 List<Integer> 也能传 List<Double>
```

## 常见误区

把 List<Object> 当成 List<String> 的父类型来接收参数，编译不通过；泛型类型参数之间没有继承关系，List<String> 不是 List<Object> 的子类型。

## 本章练习

写一个泛型方法，接收任意类型的列表和一个比较器，返回其中最大的元素；再用 ? extends 通配符写一个只读的求和工具方法。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a2,'软件工程','Java','泛型');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第3章 · 迭代、Stream 与性能取舍','能用 Stream 把过滤、映射、聚合写成一条链，并判断什么时候普通循环更合适。',3,'published');
set @ch3 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch3,'迭代、Stream 与性能取舍 · 讲解视频','video',311,1,1,'published');
set @v3 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v3,'video','/uploads/1779430545143-demo-video.mp4','迭代、Stream 与性能取舍 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch3,'迭代、Stream 与性能取舍','article',300,1,2,'published');
set @a3 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a3,'article','## 学习目标

能用 Stream 把过滤、映射、聚合写成一条链，并判断什么时候普通循环更合适。

## 核心概念

1. Stream 是数据处理的管道，filter 只保留满足条件的元素，map 做一对一转换，collect 把结果收集回集合。
2. Stream 是惰性求值的，没有终止操作（collect、forEach、reduce）时中间操作不会执行。
3. 对小数据量，普通 for 循环比 Stream 更快且更省内存；数据量大或逻辑复杂时，Stream 的可读性优势更明显。
4. parallelStream 默认使用公共 ForkJoinPool，在 Web 应用的请求线程里滥用会拖垮整个进程，必须谨慎。

## 示例与操作

```
List<String> names = students.stream()
    .filter(student -> student.getScore() >= 60)
    .sorted(Comparator.comparing(Student::getScore).reversed())
    .map(Student::getName)
    .limit(10)
    .collect(Collectors.toList());
```

## 常见误区

在 Stream 的 lambda 里修改外部集合，既破坏函数式风格也容易引发并发问题；把 Stream 当成可重复遍历的集合，第二次调用就会抛 IllegalStateException。

## 本章练习

给定一批订单对象，用 Stream 统计每个用户的总金额，筛出总额超过 1000 的用户并按金额降序输出。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a3,'软件工程','Java','Stream 与迭代');

-- Java 并发编程与线程安全（advanced · 进阶）
insert into resources(teacher_id,category_id,direction_id,title,subject,type,level,estimated_minutes,learner_count,status,review_status,reviewed_at,lifecycle_status,description,content) values(47,1,1,'Java 并发编程与线程安全','Java','video','进阶',36,0,1,'approved',now(),'active','从线程生命周期讲到线程池与并发容器，重点解决共享可变状态带来的可见性与原子性问题。','从线程生命周期讲到线程池与并发容器，重点解决共享可变状态带来的可见性与原子性问题。

## 课程章节
1. 线程生命周期与同步原语
2. 线程池与任务编排
3. 并发容器与内存可见性

## 学习建议

建议按章顺序学习，每章先看视频建立直观印象，再读图文讲义把概念与操作对齐，最后完成章末练习。遇到报错时先读错误信息，再定位到具体代码行，不要凭猜测反复改动。');
set @rid := last_insert_id();
insert into courses(legacy_resource_id,teacher_id,title,subject,description) values(@rid,47,'Java 并发编程与线程安全','Java','从线程生命周期讲到线程池与并发容器，重点解决共享可变状态带来的可见性与原子性问题。');
set @cid := last_insert_id();
insert into course_learning_stages(resource_id,stage_code) values(@rid,'advanced');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第1章 · 线程生命周期与同步原语','能说清一个线程从创建到结束经过哪些状态，并用合适的原语保护共享数据。',1,'published');
set @ch1 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch1,'线程生命周期与同步原语 · 讲解视频','video',311,1,1,'published');
set @v1 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v1,'video','/uploads/1779430126093-录制_2026_05_20_11_19_28_246.mp4','线程生命周期与同步原语 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch1,'线程生命周期与同步原语','article',300,1,2,'published');
set @a1 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a1,'article','## 学习目标

能说清一个线程从创建到结束经过哪些状态，并用合适的原语保护共享数据。

## 核心概念

1. 线程状态包括 NEW、RUNNABLE、BLOCKED、WAITING、TIMED_WAITING、TERMINATED，BLOCKED 专指等待进入 synchronized 块。
2. synchronized 保证同一时刻只有一个线程进入临界区，同时建立 happens-before 关系，退出时把修改刷新到主内存。
3. volatile 只保证可见性和禁止指令重排，不保证复合操作的原子性，i++ 用它修饰依然是线程不安全的。
4. wait/notify 必须在持有同一把锁时调用，且要用 while 而不是 if 包裹条件判断，防止虚假唤醒。

## 示例与操作

```
private int count = 0;
private final Object lock = new Object();

public void increment() {
    synchronized (lock) {
        count++;
    }
}
```

## 常见误区

对 Integer、String 这类不可变对象加锁，每次赋值都换了锁对象，同步形同虚设；用 if 判断等待条件被唤醒后不再检查，导致条件并不成立时继续执行。

## 本章练习

用两个线程各执行一万次自增，先不加任何同步观察结果，再用 synchronized 修正，比较两次输出的差异并解释原因。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a1,'软件工程','Java','线程与同步');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第2章 · 线程池与任务编排','能配置一个参数合理的线程池，并说清核心线程、队列、最大线程之间的配合关系。',2,'published');
set @ch2 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch2,'线程池与任务编排 · 讲解视频','video',311,1,1,'published');
set @v2 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v2,'video','/uploads/1779430126093-录制_2026_05_20_11_19_28_246.mp4','线程池与任务编排 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch2,'线程池与任务编排','article',300,1,2,'published');
set @a2 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a2,'article','## 学习目标

能配置一个参数合理的线程池，并说清核心线程、队列、最大线程之间的配合关系。

## 核心概念

1. 任务提交后先在核心线程执行，核心线程满了进队列，队列满了才扩容到最大线程数，再满则触发拒绝策略。
2. 队列容量选择决定行为：无界队列会让 maximumPoolSize 失效，可能导致内存堆积；有界队列配合 CallerRunsPolicy 能形成背压。
3. CPU 密集型任务线程数接近核数，IO 密集型可以适当放大到核数的数倍，最终以压测结果为准。
4. 线程池必须显式关闭，否则核心线程会阻止 JVM 退出；生产环境要给线程起有意义的名字，方便排查。

## 示例与操作

```
ThreadPoolExecutor pool = new ThreadPoolExecutor(
    4, 8, 60L, TimeUnit.SECONDS,
    new ArrayBlockingQueue<>(100),
    new ThreadFactory() { int i = 0; public Thread newThread(Runnable r) {
        return new Thread(r, "order-worker-" + (++i)); } },
    new ThreadPoolExecutor.CallerRunsPolicy());
```

## 常见误区

直接用 Executors.newFixedThreadPool 创建无界队列线程池，任务积压时不会拒绝而是持续占用内存；把耗时很长的阻塞任务提交到小线程池，会把整个池子拖死。

## 本章练习

实现一个线程池，提交 200 个短任务，记录任务完成顺序与拒绝次数；把队列容量改成 10 再跑一次，解释结果变化。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a2,'软件工程','Java','线程池');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第3章 · 并发容器与内存可见性','在多线程读写场景下选择正确的容器，避免自己用锁包装普通集合。',3,'published');
set @ch3 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch3,'并发容器与内存可见性 · 讲解视频','video',311,1,1,'published');
set @v3 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v3,'video','/uploads/1779430126093-录制_2026_05_20_11_19_28_246.mp4','并发容器与内存可见性 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch3,'并发容器与内存可见性','article',300,1,2,'published');
set @a3 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a3,'article','## 学习目标

在多线程读写场景下选择正确的容器，避免自己用锁包装普通集合。

## 核心概念

1. ConcurrentHashMap 用分段/CAS 与桶级锁降低竞争，读操作基本无锁，适合高并发读写；Hashtable 和 synchronizedMap 是整表锁。
2. CopyOnWriteArrayList 写时复制，读多写少时性能好，但每次写都复制整个数组，写频繁时内存和耗时都很高。
3. AtomicInteger、LongAdder 基于 CAS 实现无锁自增，LongAdder 在高竞争下把计数分散到多个单元，吞吐更好。
4. happens-before 是判断可见性的依据：同一线程内的操作顺序、锁的释放与获取、volatile 写与读、线程启动与 join 都建立该关系。

## 示例与操作

```
ConcurrentHashMap<String, AtomicInteger> hits = new ConcurrentHashMap<>();
hits.computeIfAbsent(path, key -> new AtomicInteger()).incrementAndGet();
// computeIfAbsent 的原子性保证并发首次写入安全
```

## 常见误区

在 ConcurrentHashMap 上用 get 判空再 put 的两步写法，两个线程之间仍有竞态；复合操作要用 computeIfAbsent、merge 这类原子方法。

## 本章练习

用 8 个线程并发统计 10 万个请求路径的访问次数，分别用 synchronizedMap 和 ConcurrentHashMap 实现，比较耗时并解释差异。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a3,'软件工程','Java','并发容器');

-- Python 语法与数据结构（foundation · 入门）
insert into resources(teacher_id,category_id,direction_id,title,subject,type,level,estimated_minutes,learner_count,status,review_status,reviewed_at,lifecycle_status,description,content) values(47,1,2,'Python 语法与数据结构','Python','video','入门',36,0,1,'approved',now(),'active','从解释执行、内置数据结构到函数与异常，建立写得出、读得懂的 Python 基本能力。','从解释执行、内置数据结构到函数与异常，建立写得出、读得懂的 Python 基本能力。

## 课程章节
1. 解释执行与基本类型
2. 列表、字典与推导式
3. 函数、模块与异常处理

## 学习建议

建议按章顺序学习，每章先看视频建立直观印象，再读图文讲义把概念与操作对齐，最后完成章末练习。遇到报错时先读错误信息，再定位到具体代码行，不要凭猜测反复改动。');
set @rid := last_insert_id();
insert into courses(legacy_resource_id,teacher_id,title,subject,description) values(@rid,47,'Python 语法与数据结构','Python','从解释执行、内置数据结构到函数与异常，建立写得出、读得懂的 Python 基本能力。');
set @cid := last_insert_id();
insert into course_learning_stages(resource_id,stage_code) values(@rid,'foundation');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第1章 · 解释执行与基本类型','理解 Python 的动态类型与缩进规则，能正确使用数字、字符串和布尔值。',1,'published');
set @ch1 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch1,'解释执行与基本类型 · 讲解视频','video',311,1,1,'published');
set @v1 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v1,'video','/uploads/1779430545143-demo-video.mp4','解释执行与基本类型 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch1,'解释执行与基本类型','article',300,1,2,'published');
set @a1 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a1,'article','## 学习目标

理解 Python 的动态类型与缩进规则，能正确使用数字、字符串和布尔值。

## 核心概念

1. Python 由解释器逐行执行，不需要编译步骤；变量只是对象的引用，赋值不会复制数据，同一对象可以有多个名字。
2. 缩进是语法的一部分，同一代码块必须保持一致的空格数，混用 Tab 与空格会直接报 IndentationError。
3. 字符串不可变，切片 s[1:4] 返回新字符串；f-string 用 {表达式} 直接插值，比 % 和 format 更清晰。
4. Python 3 的除法 / 总是返回浮点数，整除用 //；None 表示空值，判断要用 is None 而不是 == None。

## 示例与操作

```
name = "小林"
score = 87.5
print(f"{name} 的成绩是 {score:.1f} 分")

values = [3, 1, 4]
first, *rest = values      # 解包：first=3, rest=[1, 4]
print(first, rest)
```

## 常见误区

把可变对象作为函数默认参数（def add(item, bucket=[])），默认值只创建一次，多次调用会共享同一个列表；用 None 做默认值再在函数内初始化。

## 本章练习

写一个函数，接收任意数量的成绩，返回平均分、最高分和不及格人数；输入为空时返回明确的提示而不是抛异常。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a1,'软件工程','Python','Python 基础语法');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第2章 · 列表、字典与推导式','根据数据特征选择列表、元组、字典或集合，并用推导式写出简洁的处理逻辑。',2,'published');
set @ch2 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch2,'列表、字典与推导式 · 讲解视频','video',311,1,1,'published');
set @v2 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v2,'video','/uploads/1779430545143-demo-video.mp4','列表、字典与推导式 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch2,'列表、字典与推导式','article',300,1,2,'published');
set @a2 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a2,'article','## 学习目标

根据数据特征选择列表、元组、字典或集合，并用推导式写出简洁的处理逻辑。

## 核心概念

1. 列表可变、有序；元组不可变，可以作为字典的键；集合无序去重，字典保存键值映射且保留插入顺序。
2. in 操作在列表上是线性查找，在集合和字典上是哈希查找，数据量大时差别非常明显。
3. 推导式把循环和条件压缩成一行，列表推导 [x*x for x in nums if x > 0]，字典推导 {k: v for k, v in pairs}。
4. sorted 返回新列表、不改原数据，list.sort 原地排序并返回 None；按多字段排序用 key=lambda item: (item.a, -item.b)。

## 示例与操作

```
records = [{"name": "A", "score": 90}, {"name": "B", "score": 75}]
passed = [r["name"] for r in records if r["score"] >= 80]
by_score = {r["name"]: r["score"] for r in records}
ranked = sorted(records, key=lambda r: r["score"], reverse=True)
```

## 常见误区

在遍历列表的同时删除元素，会跳过部分元素；应遍历副本或先用推导式生成新列表。把列表直接赋值给另一个变量不会复制，修改其中一个另一个也跟着变。

## 本章练习

给定一组学生记录，输出按分数降序的前三名，并统计每个分数段的人数；要求用推导式完成筛选，用字典保存统计结果。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a2,'软件工程','Python','Python 数据结构');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第3章 · 函数、模块与异常处理','能拆分函数职责、组织模块导入，并用异常处理让程序在异常输入下依然可控。',3,'published');
set @ch3 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch3,'函数、模块与异常处理 · 讲解视频','video',311,1,1,'published');
set @v3 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v3,'video','/uploads/1779430545143-demo-video.mp4','函数、模块与异常处理 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch3,'函数、模块与异常处理','article',300,1,2,'published');
set @a3 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a3,'article','## 学习目标

能拆分函数职责、组织模块导入，并用异常处理让程序在异常输入下依然可控。

## 核心概念

1. 函数用 def 定义，*args 接收位置参数元组，**kwargs 接收关键字参数字典；返回值用元组一次返回多个结果。
2. 模块是 .py 文件，包是带 __init__.py 的目录；from module import name 只导入指定对象，避免污染命名空间。
3. 异常处理用 try/except/else/finally，except 要捕获具体异常类型，捕获 Exception 再静默忽略会掩盖真正的 bug。
4. raise 主动抛出异常表达业务错误，自定义异常继承 Exception 并携带上下文信息，比返回错误码更容易追溯。

## 示例与操作

```
class ScoreError(ValueError):
    pass

def parse_score(text):
    try:
        value = float(text)
    except (TypeError, ValueError) as error:
        raise ScoreError(f"无法解析成绩：{text!r}") from error
    if not 0 <= value <= 100:
        raise ScoreError(f"成绩超出范围：{value}")
    return value
```

## 常见误区

用 except: 捕获所有异常（包括键盘中断），让真正的错误消失在日志之外；在 except 里只写 pass，问题被静默吞掉。

## 本章练习

写一个成绩录入函数：非法输入抛出自定义异常并保留原始错误链；再写一段调用代码，分别处理成功和失败两种情况。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a3,'软件工程','Python','Python 函数与模块');

-- Python 数据处理与可视化（intermediate · 中级）
insert into resources(teacher_id,category_id,direction_id,title,subject,type,level,estimated_minutes,learner_count,status,review_status,reviewed_at,lifecycle_status,description,content) values(47,1,2,'Python 数据处理与可视化','Python','video','中级',36,0,1,'approved',now(),'active','用 NumPy、Pandas 与 Matplotlib 完成一条从原始表格到可读图表的分析链路。','用 NumPy、Pandas 与 Matplotlib 完成一条从原始表格到可读图表的分析链路。

## 课程章节
1. NumPy 数组与向量化
2. Pandas 数据清洗与聚合
3. Matplotlib 图表表达

## 学习建议

建议按章顺序学习，每章先看视频建立直观印象，再读图文讲义把概念与操作对齐，最后完成章末练习。遇到报错时先读错误信息，再定位到具体代码行，不要凭猜测反复改动。');
set @rid := last_insert_id();
insert into courses(legacy_resource_id,teacher_id,title,subject,description) values(@rid,47,'Python 数据处理与可视化','Python','用 NumPy、Pandas 与 Matplotlib 完成一条从原始表格到可读图表的分析链路。');
set @cid := last_insert_id();
insert into course_learning_stages(resource_id,stage_code) values(@rid,'intermediate');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第1章 · NumPy 数组与向量化','理解 ndarray 的形状与 dtype，用向量化运算替代 Python 循环。',1,'published');
set @ch1 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch1,'NumPy 数组与向量化 · 讲解视频','video',311,1,1,'published');
set @v1 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v1,'video','/uploads/1779430126093-录制_2026_05_20_11_19_28_246.mp4','NumPy 数组与向量化 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch1,'NumPy 数组与向量化','article',300,1,2,'published');
set @a1 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a1,'article','## 学习目标

理解 ndarray 的形状与 dtype，用向量化运算替代 Python 循环。

## 核心概念

1. ndarray 是同类型元素的连续内存块，shape 描述各维度长度，dtype 决定元素类型和占用字节。
2. 向量化运算把循环交给底层 C 实现，arr * 2 比 for 循环快一到两个数量级。
3. 广播规则：从最后一维开始对齐，维度相等或其中一个为 1 才能广播，否则报形状不匹配。
4. 布尔索引 arr[arr > 0] 用于筛选，花式索引 arr[[0, 2, 4]] 按位置取值，切片返回的是视图不是副本。

## 示例与操作

```
import numpy as np
scores = np.array([[88, 92, 79], [70, 65, 81]])
print(scores.shape)          # (2, 3)
print(scores.mean(axis=1))   # 每个学生的平均分
top = scores[scores >= 90]   # 布尔索引筛选
```

## 常见误区

对切片结果赋值会同时修改原数组，因为它是视图；需要独立副本时用 .copy()。把列表和数组混用做运算，结果可能与预期不符。

## 本章练习

生成一个 5 行 3 列的成绩矩阵，计算每行均值与每列最高分，再用布尔索引取出所有不及格的分数位置。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a1,'软件工程','Python','NumPy 数组');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第2章 · Pandas 数据清洗与聚合','把一份脏表格处理成可分析的 DataFrame，并完成分组统计。',2,'published');
set @ch2 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch2,'Pandas 数据清洗与聚合 · 讲解视频','video',311,1,1,'published');
set @v2 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v2,'video','/uploads/1779430126093-录制_2026_05_20_11_19_28_246.mp4','Pandas 数据清洗与聚合 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch2,'Pandas 数据清洗与聚合','article',300,1,2,'published');
set @a2 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a2,'article','## 学习目标

把一份脏表格处理成可分析的 DataFrame，并完成分组统计。

## 核心概念

1. DataFrame 是带标签的二维表，Series 是单列；读取时用 dtype 和 parse_dates 提前约束类型，能省掉大量后续转换。
2. 缺失值用 isna() 定位，处理方式包括删除 dropna、填充 fillna，选择取决于缺失比例和业务含义。
3. groupby 是拆分-应用-合并的过程，配合 agg 可以对不同列使用不同聚合函数。
4. merge 类似 SQL 的 join，how 参数决定保留哪一侧；连接前检查键的唯一性，否则会产生行数膨胀。

## 示例与操作

```
import pandas as pd
df = pd.read_csv("orders.csv", parse_dates=["created_at"])
df = df.dropna(subset=["user_id"])
df["amount"] = df["amount"].fillna(0)
summary = df.groupby("user_id").agg(
    orders=("id", "count"),
    total=("amount", "sum"),
).sort_values("total", ascending=False)
```

## 常见误区

在 DataFrame 的切片上直接赋值触发 SettingWithCopyWarning，后续修改可能不生效；应使用 .loc 或先 .copy()。链式索引 df[df.a > 1]["b"] = 0 是典型错误写法。

## 本章练习

读入一份订单表，统计每个用户的下单次数与总金额，找出金额最高但下单次数只有一次的用户，并说明数据质量问题。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a2,'软件工程','Python','Pandas 数据分析');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第3章 · Matplotlib 图表表达','根据数据类型选择图表形式，并让图表在不看正文时也能被读懂。',3,'published');
set @ch3 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch3,'Matplotlib 图表表达 · 讲解视频','video',311,1,1,'published');
set @v3 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v3,'video','/uploads/1779430126093-录制_2026_05_20_11_19_28_246.mp4','Matplotlib 图表表达 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch3,'Matplotlib 图表表达','article',300,1,2,'published');
set @a3 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a3,'article','## 学习目标

根据数据类型选择图表形式，并让图表在不看正文时也能被读懂。

## 核心概念

1. 比较类别多少用柱状图，看趋势用折线图，看分布用直方图或箱线图，看两变量关系用散点图。
2. 一张图只表达一个主要信息：标题写结论而不是字段名，坐标轴要有单位，图例要能区分系列。
3. 中文显示需要显式指定字体，否则出现方块；负号显示也要单独设置 axes.unicode_minus。
4. subplots 组织多图对比时共享坐标轴范围，才能让读者直接比较高低。

## 示例与操作

```
import matplotlib.pyplot as plt
plt.rcParams["font.sans-serif"] = ["Microsoft YaHei"]
plt.rcParams["axes.unicode_minus"] = False

fig, ax = plt.subplots(figsize=(7, 4))
ax.bar(summary.index[:10], summary["total"][:10], color="#2f5d8a")
ax.set_title("消费金额前十用户")
ax.set_ylabel("金额（元）")
fig.tight_layout()
fig.savefig("top-users.png", dpi=160)
```

## 常见误区

纵轴不从 0 开始的柱状图会放大差异，造成误导；同一张图堆叠过多系列，读者无法分辨。

## 本章练习

用上一章的分组统计结果画两张图：用户消费金额前十的柱状图、以及订单金额的分布直方图，并各写一句结论式标题。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a3,'软件工程','Python','数据可视化');

-- HTML 与 CSS 布局基础（foundation · 入门）
insert into resources(teacher_id,category_id,direction_id,title,subject,type,level,estimated_minutes,learner_count,status,review_status,reviewed_at,lifecycle_status,description,content) values(47,1,4,'HTML 与 CSS 布局基础','前端开发','video','入门',36,0,1,'approved',now(),'active','从语义化标签、盒模型到 Flex 与 Grid，把设计稿还原成结构清晰、能自适应的页面。','从语义化标签、盒模型到 Flex 与 Grid，把设计稿还原成结构清晰、能自适应的页面。

## 课程章节
1. 语义化结构与盒模型
2. Flex 与 Grid 布局
3. 响应式与可访问性

## 学习建议

建议按章顺序学习，每章先看视频建立直观印象，再读图文讲义把概念与操作对齐，最后完成章末练习。遇到报错时先读错误信息，再定位到具体代码行，不要凭猜测反复改动。');
set @rid := last_insert_id();
insert into courses(legacy_resource_id,teacher_id,title,subject,description) values(@rid,47,'HTML 与 CSS 布局基础','前端开发','从语义化标签、盒模型到 Flex 与 Grid，把设计稿还原成结构清晰、能自适应的页面。');
set @cid := last_insert_id();
insert into course_learning_stages(resource_id,stage_code) values(@rid,'foundation');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第1章 · 语义化结构与盒模型','用语义化标签表达页面结构，并能准确计算一个元素的实际占位尺寸。',1,'published');
set @ch1 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch1,'语义化结构与盒模型 · 讲解视频','video',311,1,1,'published');
set @v1 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v1,'video','/uploads/1779430545143-demo-video.mp4','语义化结构与盒模型 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch1,'语义化结构与盒模型','article',300,1,2,'published');
set @a1 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a1,'article','## 学习目标

用语义化标签表达页面结构，并能准确计算一个元素的实际占位尺寸。

## 核心概念

1. header、nav、main、section、article、footer 表达结构含义，比一堆 div 更利于无障碍与搜索引擎理解。
2. 盒模型由 content、padding、border、margin 组成；默认 box-sizing 是 content-box，设置的 width 不含内边距和边框。
3. 统一设置 box-sizing: border-box 后，width 即为元素最终占位宽度，布局计算更直观。
4. margin 相邻时会发生合并，取较大值；父子元素之间也可能发生穿透，用 padding 或 BFC 可以规避。

## 示例与操作

```
*, *::before, *::after { box-sizing: border-box; }

.card {
  width: 320px;
  padding: 16px;
  border: 1px solid #d8e0ea;
}
/* border-box 下 .card 实际宽度仍是 320px */
```

## 常见误区

忘记设置 border-box，加内边距后卡片被撑破容器；用固定高度承载文本内容，文字一多就溢出。

## 本章练习

写一个课程卡片：封面、标题、两行描述、底部进度条，要求文字超出时省略而不撑破卡片。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a1,'软件工程','前端开发','HTML 与盒模型');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第2章 · Flex 与 Grid 布局','能判断一行排列用 Flex、二维网格用 Grid，并写对主轴与交叉轴的对齐属性。',2,'published');
set @ch2 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch2,'Flex 与 Grid 布局 · 讲解视频','video',311,1,1,'published');
set @v2 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v2,'video','/uploads/1779430545143-demo-video.mp4','Flex 与 Grid 布局 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch2,'Flex 与 Grid 布局','article',300,1,2,'published');
set @a2 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a2,'article','## 学习目标

能判断一行排列用 Flex、二维网格用 Grid，并写对主轴与交叉轴的对齐属性。

## 核心概念

1. Flex 是一维布局，display:flex 后主轴方向由 flex-direction 决定，justify-content 控制主轴对齐，align-items 控制交叉轴。
2. flex: 1 是 flex-grow:1、flex-shrink:1、flex-basis:0% 的简写，常用于让子项等分剩余空间。
3. Grid 是二维布局，grid-template-columns 定义列轨道，repeat(auto-fill, minmax(220px, 1fr)) 能实现自适应列数。
4. gap 同时控制行列间距，比给子元素加 margin 更干净，不会产生首尾多余间距。

## 示例与操作

```
.list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 16px;
}
.row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
```

## 常见误区

在 Flex 子项上设 width 又设 flex:1，实际宽度由 flex-basis 决定，width 被忽略；Grid 中用 1fr 但不设 minmax，内容过长会把轨道撑开。

## 本章练习

用 Grid 实现一个课程卡片列表：宽屏三列、窄屏一列，卡片等高且间距一致。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a2,'软件工程','前端开发','CSS 布局');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第3章 · 响应式与可访问性','让页面从手机到桌面都可用，并保证键盘和读屏用户能正常操作。',3,'published');
set @ch3 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch3,'响应式与可访问性 · 讲解视频','video',311,1,1,'published');
set @v3 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v3,'video','/uploads/1779430545143-demo-video.mp4','响应式与可访问性 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch3,'响应式与可访问性','article',300,1,2,'published');
set @a3 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a3,'article','## 学习目标

让页面从手机到桌面都可用，并保证键盘和读屏用户能正常操作。

## 核心概念

1. viewport meta 标签是移动端适配的前提，缺少它页面会按桌面宽度缩放。
2. 媒体查询用 min-width 从小到大叠加（移动优先），断点按内容需要确定，而不是照抄设备尺寸。
3. 相对单位 em 依赖父级字号、rem 依赖根字号，用 rem 定义间距更利于用户调整字号。
4. 可访问性要求：图片有 alt、按钮有可读文本、焦点可见、颜色对比度足够。

## 示例与操作

```
@media (min-width: 768px) {
  .list { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (min-width: 1200px) {
  .list { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}

.button:focus-visible { outline: 2px solid #2f5d8a; outline-offset: 2px; }
```

## 常见误区

用 outline: none 去掉焦点样式却不补替代方案，键盘用户无法判断当前焦点位置；把文字做成图片，读屏软件读不到内容。

## 本章练习

给课程卡片列表加上两个断点，用键盘 Tab 遍历所有可点击元素，检查焦点是否始终可见。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a3,'软件工程','前端开发','响应式设计');

-- JavaScript 与 DOM 交互（intermediate · 中级）
insert into resources(teacher_id,category_id,direction_id,title,subject,type,level,estimated_minutes,learner_count,status,review_status,reviewed_at,lifecycle_status,description,content) values(47,1,4,'JavaScript 与 DOM 交互','前端开发','video','中级',36,0,1,'approved',now(),'active','理解作用域与事件循环，用事件委托和异步请求把静态页面变成可交互界面。','理解作用域与事件循环，用事件委托和异步请求把静态页面变成可交互界面。

## 课程章节
1. 作用域、闭包与事件循环
2. DOM 操作与事件委托
3. 异步请求与错误处理

## 学习建议

建议按章顺序学习，每章先看视频建立直观印象，再读图文讲义把概念与操作对齐，最后完成章末练习。遇到报错时先读错误信息，再定位到具体代码行，不要凭猜测反复改动。');
set @rid := last_insert_id();
insert into courses(legacy_resource_id,teacher_id,title,subject,description) values(@rid,47,'JavaScript 与 DOM 交互','前端开发','理解作用域与事件循环，用事件委托和异步请求把静态页面变成可交互界面。');
set @cid := last_insert_id();
insert into course_learning_stages(resource_id,stage_code) values(@rid,'intermediate');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第1章 · 作用域、闭包与事件循环','能解释一段代码里变量的可见范围，以及异步回调为什么在同步代码之后执行。',1,'published');
set @ch1 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch1,'作用域、闭包与事件循环 · 讲解视频','video',311,1,1,'published');
set @v1 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v1,'video','/uploads/1779430126093-录制_2026_05_20_11_19_28_246.mp4','作用域、闭包与事件循环 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch1,'作用域、闭包与事件循环','article',300,1,2,'published');
set @a1 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a1,'article','## 学习目标

能解释一段代码里变量的可见范围，以及异步回调为什么在同步代码之后执行。

## 核心概念

1. var 是函数作用域且会提升，let/const 是块级作用域并有暂时性死区，在声明前访问会抛错。
2. 闭包是函数与其词法环境的组合，让内部函数在外部函数返回后仍能访问外部变量，常用于封装私有状态。
3. 事件循环先执行同步代码，再清空微任务队列（Promise.then），然后取一个宏任务（setTimeout）执行。
4. for 循环里用 var 声明索引，回调执行时拿到的都是最终值；用 let 则每轮生成独立绑定。

## 示例与操作

```
for (let i = 0; i < 3; i++) {
  setTimeout(() => console.log(i), 0);   // 0 1 2
}
console.log("sync");                     // 先输出 sync

function counter() {
  let count = 0;
  return () => ++count;                  // 闭包保存 count
}
```

## 常见误区

把 var 换成 let 却仍在循环外引用变量，导致 ReferenceError；在 Promise 里用 try/catch 包住异步逻辑，捕获不到内部的拒绝。

## 本章练习

用闭包实现一个计数器，要求外部无法直接修改内部数值；再写一段包含 setTimeout 与 Promise 的代码，先预测输出顺序再运行验证。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a1,'软件工程','前端开发','JavaScript 核心机制');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第2章 · DOM 操作与事件委托','用最少的事件监听处理动态列表，并避免频繁操作 DOM 带来的性能问题。',2,'published');
set @ch2 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch2,'DOM 操作与事件委托 · 讲解视频','video',311,1,1,'published');
set @v2 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v2,'video','/uploads/1779430126093-录制_2026_05_20_11_19_28_246.mp4','DOM 操作与事件委托 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch2,'DOM 操作与事件委托','article',300,1,2,'published');
set @a2 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a2,'article','## 学习目标

用最少的事件监听处理动态列表，并避免频繁操作 DOM 带来的性能问题。

## 核心概念

1. querySelector 返回第一个匹配元素，querySelectorAll 返回静态 NodeList；动态增删后需要重新查询。
2. 事件冒泡让子元素的事件向上传递，把监听器挂在父容器上、通过 event.target 判断来源，就是事件委托。
3. 频繁读写 DOM 会触发反复重排重绘，批量更新应先在内存中拼好结构，再一次性插入。
4. textContent 只处理文本、不会解析标签，比 innerHTML 更安全，能避免用户输入被当作 HTML 执行。

## 示例与操作

```
list.addEventListener("click", event => {
  const button = event.target.closest("button[data-id]");
  if (!button) return;
  select(button.dataset.id);
});

const fragment = document.createDocumentFragment();
items.forEach(item => fragment.append(renderCard(item)));
list.append(fragment);
```

## 常见误区

给列表每一项单独绑定事件，列表重渲染后旧监听器失效或重复绑定；把用户输入直接拼进 innerHTML，造成 XSS。

## 本章练习

实现一个可增删的待办列表，用事件委托处理删除按钮，删除后焦点与计数同步更新。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a2,'软件工程','前端开发','DOM 与事件');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第3章 · 异步请求与错误处理','正确地发请求、处理加载与失败状态，并避免竞态导致的数据错乱。',3,'published');
set @ch3 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch3,'异步请求与错误处理 · 讲解视频','video',311,1,1,'published');
set @v3 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v3,'video','/uploads/1779430126093-录制_2026_05_20_11_19_28_246.mp4','异步请求与错误处理 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch3,'异步请求与错误处理','article',300,1,2,'published');
set @a3 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a3,'article','## 学习目标

正确地发请求、处理加载与失败状态，并避免竞态导致的数据错乱。

## 核心概念

1. fetch 只有在网络层失败时 reject，HTTP 404/500 仍会 resolve，必须检查 response.ok。
2. async/await 让异步代码读起来像同步，但错误要用 try/catch 捕获，否则变成未处理的拒绝。
3. 快速切换筛选条件时，先发的请求可能后返回，用 AbortController 取消旧请求或校验请求序号。
4. 用户可感知的状态至少三种：加载中、成功、失败并提供重试，不能只有空白页面。

## 示例与操作

```
async function load(keyword, signal) {
  try {
    const response = await fetch(`/api/courses?keyword=${encodeURIComponent(keyword)}`, { signal });
    if (!response.ok) throw new Error(`请求失败：${response.status}`);
    return await response.json();
  } catch (error) {
    if (error.name === "AbortError") return null;
    throw error;
  }
}
```

## 常见误区

只判断 Promise 是否 reject、不看 response.ok，服务端返回 500 时页面当作成功渲染空数据；请求参数不做 encodeURIComponent，关键词含 & 时参数被截断。

## 本章练习

实现一个带搜索框的课程列表：输入停止 300ms 后发请求，请求期间显示加载状态，失败时展示错误信息和重试按钮。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a3,'软件工程','前端开发','异步请求');

-- React 组件与状态管理（advanced · 进阶）
insert into resources(teacher_id,category_id,direction_id,title,subject,type,level,estimated_minutes,learner_count,status,review_status,reviewed_at,lifecycle_status,description,content) values(47,1,4,'React 组件与状态管理','前端开发','video','进阶',36,0,1,'approved',now(),'active','从组件拆分、状态提升到副作用与性能优化，构建可维护的中型前端应用。','从组件拆分、状态提升到副作用与性能优化，构建可维护的中型前端应用。

## 课程章节
1. 组件、属性与状态
2. 副作用与数据流
3. 性能优化与可维护性

## 学习建议

建议按章顺序学习，每章先看视频建立直观印象，再读图文讲义把概念与操作对齐，最后完成章末练习。遇到报错时先读错误信息，再定位到具体代码行，不要凭猜测反复改动。');
set @rid := last_insert_id();
insert into courses(legacy_resource_id,teacher_id,title,subject,description) values(@rid,47,'React 组件与状态管理','前端开发','从组件拆分、状态提升到副作用与性能优化，构建可维护的中型前端应用。');
set @cid := last_insert_id();
insert into course_learning_stages(resource_id,stage_code) values(@rid,'advanced');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第1章 · 组件、属性与状态','能判断一段 UI 该拆成几个组件，以及某个数据应该放在谁的状态里。',1,'published');
set @ch1 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch1,'组件、属性与状态 · 讲解视频','video',311,1,1,'published');
set @v1 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v1,'video','/uploads/1779430545143-demo-video.mp4','组件、属性与状态 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch1,'组件、属性与状态','article',300,1,2,'published');
set @a1 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a1,'article','## 学习目标

能判断一段 UI 该拆成几个组件，以及某个数据应该放在谁的状态里。

## 核心概念

1. 组件是返回 UI 的函数，props 只读、由父级传入，state 由组件自己维护并通过 setState 触发重渲染。
2. 状态提升：多个组件需要共享同一份数据时，把它放到最近的公共父级，通过 props 向下传递、通过回调向上通知。
3. 列表渲染必须提供稳定的 key，用数组下标作为 key 在插入或排序时会导致状态错位。
4. 受控组件把表单值交给 state 管理，非受控组件用 ref 直接读 DOM，需要即时校验时受控更合适。

## 示例与操作

```
function CourseList({ courses, onSelect, selectedId }) {
  return (
    <ul>
      {courses.map(course => (
        <li key={course.id}>
          <button aria-pressed={course.id === selectedId} onClick={() => onSelect(course.id)}>
            {course.title}
          </button>
        </li>
      ))}
    </ul>
  );
}
```

## 常见误区

直接修改 state 对象（state.items.push(x)）不会触发重渲染，必须返回新对象或新数组；用 index 作 key 后删除中间项，输入框内容会串到别的行。

## 本章练习

把课程列表拆成列表容器与卡片两个组件，选中状态提升到容器，用 aria-pressed 反映当前选中项。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a1,'软件工程','前端开发','React 组件');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第2章 · 副作用与数据流','正确使用 useEffect 完成请求与订阅，并写对依赖数组避免重复请求。',2,'published');
set @ch2 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch2,'副作用与数据流 · 讲解视频','video',311,1,1,'published');
set @v2 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v2,'video','/uploads/1779430545143-demo-video.mp4','副作用与数据流 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch2,'副作用与数据流','article',300,1,2,'published');
set @a2 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a2,'article','## 学习目标

正确使用 useEffect 完成请求与订阅，并写对依赖数组避免重复请求。

## 核心概念

1. useEffect 在渲染提交后执行，依赖数组决定何时重新执行；空数组表示只在挂载时执行一次。
2. 清理函数在依赖变化或组件卸载前执行，用于取消请求、清除定时器、解绑事件。
3. 依赖数组遗漏变量会读到过期闭包中的旧值；把函数放进依赖又会导致每次渲染都重建，需要用 useCallback 稳定引用。
4. 在渲染函数里直接发请求会造成重复调用，数据获取应放在 effect 或框架的数据层里。

## 示例与操作

```
useEffect(() => {
  const controller = new AbortController();
  setStatus("loading");
  load(courseId, controller.signal)
    .then(data => { if (data) { setCourse(data); setStatus("ready"); } })
    .catch(() => setStatus("error"));
  return () => controller.abort();
}, [courseId]);
```

## 常见误区

依赖数组写成 [] 却使用了 courseId，切换课程时页面不更新；在 effect 里 setState 又没有终止条件，造成无限循环。

## 本章练习

实现课程详情的加载：切换课程时取消上一次请求，加载中显示骨架屏，失败时提供重试。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a2,'软件工程','前端开发','React 副作用');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第3章 · 性能优化与可维护性','能定位真正的性能瓶颈，而不是给每个组件盲目套 memo。',3,'published');
set @ch3 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch3,'性能优化与可维护性 · 讲解视频','video',311,1,1,'published');
set @v3 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v3,'video','/uploads/1779430545143-demo-video.mp4','性能优化与可维护性 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch3,'性能优化与可维护性','article',300,1,2,'published');
set @a3 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a3,'article','## 学习目标

能定位真正的性能瓶颈，而不是给每个组件盲目套 memo。

## 核心概念

1. 先用 React DevTools Profiler 找出渲染耗时最长的组件，再决定优化哪一处。
2. React.memo 只在 props 浅比较相等时跳过渲染，父级每次传入新对象会让它失效。
3. useMemo 缓存计算结果、useCallback 缓存函数引用，滥用会带来额外的比较成本。
4. 长列表用虚拟滚动只渲染可视区域，比任何 memo 优化都更有效。

## 示例与操作

```
const visible = useMemo(
  () => courses.filter(course => course.title.includes(keyword)),
  [courses, keyword]
);

const handleSelect = useCallback(id => setSelectedId(id), []);
```

## 常见误区

把 useMemo 用在极廉价的运算上，比较依赖的开销超过计算本身；为了“优化”给所有组件加 memo，代码可读性下降却没有可测收益。

## 本章练习

构造一个 1000 条数据的列表，先用 Profiler 记录一次筛选的渲染耗时，再做虚拟滚动或 memo 优化，对比前后数据。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a3,'软件工程','前端开发','React 性能优化');

-- SQL 查询与索引基础（foundation · 入门）
insert into resources(teacher_id,category_id,direction_id,title,subject,type,level,estimated_minutes,learner_count,status,review_status,reviewed_at,lifecycle_status,description,content) values(47,1,5,'SQL 查询与索引基础','数据库','video','入门',36,0,1,'approved',now(),'active','从建表约束到多表连接与索引，写出结果正确、执行高效的查询。','从建表约束到多表连接与索引，写出结果正确、执行高效的查询。

## 课程章节
1. 关系模型与建表约束
2. 查询、连接与聚合
3. 索引与执行计划

## 学习建议

建议按章顺序学习，每章先看视频建立直观印象，再读图文讲义把概念与操作对齐，最后完成章末练习。遇到报错时先读错误信息，再定位到具体代码行，不要凭猜测反复改动。');
set @rid := last_insert_id();
insert into courses(legacy_resource_id,teacher_id,title,subject,description) values(@rid,47,'SQL 查询与索引基础','数据库','从建表约束到多表连接与索引，写出结果正确、执行高效的查询。');
set @cid := last_insert_id();
insert into course_learning_stages(resource_id,stage_code) values(@rid,'foundation');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第1章 · 关系模型与建表约束','为业务设计规范的表结构，并用约束把数据质量问题挡在写入之前。',1,'published');
set @ch1 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch1,'关系模型与建表约束 · 讲解视频','video',311,1,1,'published');
set @v1 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v1,'video','/uploads/1779430126093-录制_2026_05_20_11_19_28_246.mp4','关系模型与建表约束 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch1,'关系模型与建表约束','article',300,1,2,'published');
set @a1 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a1,'article','## 学习目标

为业务设计规范的表结构，并用约束把数据质量问题挡在写入之前。

## 核心概念

1. 主键唯一标识一行，外键保证引用完整性；删除被引用的父行时，用 on delete restrict 阻止误删。
2. 字段类型按语义选择：金额用 decimal 而不是 float，时间用 datetime 或 timestamp，状态用枚举或短字符串。
3. not null 与 default 是低成本的数据质量保障；允许为空时要明确 null 表达的是未知还是无。
4. 命名统一用下划线小写，索引与约束命名带表名前缀，后续排查问题时能快速定位。

## 示例与操作

```
create table course_lessons (
  id bigint primary key auto_increment,
  chapter_id bigint not null,
  title varchar(180) not null,
  status enum(''draft'',''published'',''disabled'') not null default ''draft'',
  sort_order int not null default 1,
  constraint fk_lesson_chapter foreign key(chapter_id) references course_chapters(id) on delete restrict
) engine=InnoDB default charset=utf8mb4;
```

## 常见误区

用 float 存金额，累加后出现 0.30000000000000004 这类误差；外键字段类型与父表不一致（int 对 bigint），导致索引失效或建表失败。

## 本章练习

设计课程、章节、课时三张表，写出建表语句并说明每张表的主键、外键和必要索引。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a1,'软件工程','数据库','关系模型');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第2章 · 查询、连接与聚合','写出正确的多表查询，并理解 where 与 having 的作用阶段差异。',2,'published');
set @ch2 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch2,'查询、连接与聚合 · 讲解视频','video',311,1,1,'published');
set @v2 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v2,'video','/uploads/1779430126093-录制_2026_05_20_11_19_28_246.mp4','查询、连接与聚合 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch2,'查询、连接与聚合','article',300,1,2,'published');
set @a2 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a2,'article','## 学习目标

写出正确的多表查询，并理解 where 与 having 的作用阶段差异。

## 核心概念

1. select 的执行顺序是 from → where → group by → having → order by → limit，别名不能在 where 中使用。
2. inner join 只保留匹配行，left join 保留左表全部行、右表缺失补 null；条件写在 on 与 where 上结果可能不同。
3. count(*) 统计行数，count(column) 忽略 null；聚合后过滤要用 having。
4. 子查询适合一次性计算，exists 在大表上通常比 in 更高效。

## 示例与操作

```
select c.title, count(l.id) lesson_count, sum(l.duration_seconds) total_seconds
from courses c
left join course_chapters ch on ch.course_id = c.id
left join course_lessons l on l.chapter_id = ch.id and l.status = ''published''
group by c.id, c.title
having count(l.id) > 0
order by total_seconds desc
limit 10;
```

## 常见误区

left join 后把右表条件写在 where 里，实际效果退化成 inner join；对 null 列使用 != 比较，结果永远不成立。

## 本章练习

统计每门课程的章节数、已发布课时数和总时长，筛出课时数大于 5 的课程并按总时长排序。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a2,'软件工程','数据库','SQL 查询');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第3章 · 索引与执行计划','能读懂 explain 的关键列，判断一个慢查询是否走了索引。',3,'published');
set @ch3 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch3,'索引与执行计划 · 讲解视频','video',311,1,1,'published');
set @v3 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v3,'video','/uploads/1779430126093-录制_2026_05_20_11_19_28_246.mp4','索引与执行计划 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch3,'索引与执行计划','article',300,1,2,'published');
set @a3 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a3,'article','## 学习目标

能读懂 explain 的关键列，判断一个慢查询是否走了索引。

## 核心概念

1. B+ 树索引把数据按索引列有序组织，等值查询与范围查询都能快速定位。
2. 联合索引遵循最左前缀原则，(a, b, c) 能支持 a、a+b、a+b+c 的查询，单独查 b 用不上。
3. 在索引列上做函数运算或隐式类型转换会导致索引失效，例如 where date(created_at) = ''2026-01-01''。
4. explain 关注 type（ref/range 优于 all）、key（实际使用的索引）、rows（预估扫描行数）、Extra（出现 filesort 说明排序未走索引）。

## 示例与操作

```
create index idx_lesson_chapter_status on course_lessons(chapter_id, status);

explain select * from course_lessons
where chapter_id = 175 and status = ''published'';
-- type=ref, key=idx_lesson_chapter_status
```

## 常见误区

给每个字段都建单列索引，写入开销大且优化器难以选择；用 like ''%关键词'' 做前缀模糊匹配，索引完全失效。

## 本章练习

为课时表设计一个联合索引，支撑“按章节查已发布课时”和“按章节+状态统计”两个查询，用 explain 验证执行计划。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a3,'软件工程','数据库','索引优化');

-- 单元测试与自动化测试（intermediate · 中级）
insert into resources(teacher_id,category_id,direction_id,title,subject,type,level,estimated_minutes,learner_count,status,review_status,reviewed_at,lifecycle_status,description,content) values(47,1,6,'单元测试与自动化测试','软件测试','video','中级',36,0,1,'approved',now(),'active','从用例设计到 JUnit 与接口自动化，建立能随代码一起演进的质量防线。','从用例设计到 JUnit 与接口自动化，建立能随代码一起演进的质量防线。

## 课程章节
1. 测试用例设计与边界值
2. JUnit 单元测试实践
3. 接口自动化与持续集成

## 学习建议

建议按章顺序学习，每章先看视频建立直观印象，再读图文讲义把概念与操作对齐，最后完成章末练习。遇到报错时先读错误信息，再定位到具体代码行，不要凭猜测反复改动。');
set @rid := last_insert_id();
insert into courses(legacy_resource_id,teacher_id,title,subject,description) values(@rid,47,'单元测试与自动化测试','软件测试','从用例设计到 JUnit 与接口自动化，建立能随代码一起演进的质量防线。');
set @cid := last_insert_id();
insert into course_learning_stages(resource_id,stage_code) values(@rid,'intermediate');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第1章 · 测试用例设计与边界值','针对一个业务规则设计出覆盖充分、数量可控的测试用例。',1,'published');
set @ch1 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch1,'测试用例设计与边界值 · 讲解视频','video',311,1,1,'published');
set @v1 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v1,'video','/uploads/1779430545143-demo-video.mp4','测试用例设计与边界值 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch1,'测试用例设计与边界值','article',300,1,2,'published');
set @a1 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a1,'article','## 学习目标

针对一个业务规则设计出覆盖充分、数量可控的测试用例。

## 核心概念

1. 等价类划分把输入空间分成若干类，每类取一个代表值，避免用例数量随取值范围暴涨。
2. 边界值分析关注区间的两端和刚刚越界的位置，缺陷最容易出现在 0、1、最大值、最大值+1 这些点。
3. 判定表适合处理多个条件组合的业务规则，能发现被遗漏的组合场景。
4. 每条用例包含前置条件、输入、操作步骤、预期结果，缺少预期结果的用例无法自动判定成败。

## 示例与操作

```
规则：成绩 0-59 不及格，60-100 及格，其余非法。
等价类：-1（非法）、0（不及格下界）、59（不及格上界）、60（及格下界）、100（及格上界）、101（非法）。
共 6 条用例覆盖全部有效与无效等价类。
```

## 常见误区

只测正常路径不测异常输入，线上一个空值就把服务打挂；用例里只写“验证功能正常”这种无法判定的预期。

## 本章练习

为“课程成绩录入”功能设计测试用例表，覆盖等价类与边界值，标注每条用例的预期结果。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a1,'软件工程','软件测试','测试用例设计');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第2章 · JUnit 单元测试实践','为一段业务逻辑写出独立的单元测试，并让测试稳定可重复。',2,'published');
set @ch2 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch2,'JUnit 单元测试实践 · 讲解视频','video',311,1,1,'published');
set @v2 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v2,'video','/uploads/1779430545143-demo-video.mp4','JUnit 单元测试实践 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch2,'JUnit 单元测试实践','article',300,1,2,'published');
set @a2 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a2,'article','## 学习目标

为一段业务逻辑写出独立的单元测试，并让测试稳定可重复。

## 核心概念

1. 单元测试只验证一个行为，方法名用 should_预期结果_when_条件 表达意图。
2. given-when-then 结构组织测试体：准备数据、执行被测方法、断言结果。
3. 一个测试只断言一个关注点，失败时能立刻知道哪条规则被破坏。
4. 依赖外部服务时用 mock 隔离，测试不应依赖数据库状态或网络可用性。

## 示例与操作

```
@Test
void should_return_zero_when_scores_empty() {
    ScoreService service = new ScoreService();
    assertEquals(0, service.average(List.of()));
}

@Test
void should_throw_when_score_out_of_range() {
    ScoreService service = new ScoreService();
    assertThrows(IllegalArgumentException.class, () -> service.record(101));
}
```

## 常见误区

测试之间共享可变状态，执行顺序变化就时好时坏；用 Thread.sleep 等待异步结果，导致测试慢且不稳定。

## 本章练习

为一个成绩计算类写 5 个单元测试，覆盖空输入、单元素、边界值、非法值和正常统计。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a2,'软件工程','软件测试','单元测试');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第3章 · 接口自动化与持续集成','让接口测试可重复执行，并接入 CI 在每次提交时自动运行。',3,'published');
set @ch3 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch3,'接口自动化与持续集成 · 讲解视频','video',311,1,1,'published');
set @v3 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v3,'video','/uploads/1779430545143-demo-video.mp4','接口自动化与持续集成 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch3,'接口自动化与持续集成','article',300,1,2,'published');
set @a3 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a3,'article','## 学习目标

让接口测试可重复执行，并接入 CI 在每次提交时自动运行。

## 核心概念

1. 接口测试关注状态码、业务码、响应结构和关键字段，不要只断言 200。
2. 用例之间要保持独立，用前置接口创建数据、用后置清理，避免相互依赖。
3. 测试数据用唯一标识生成（如时间戳），避免重复运行造成主键冲突。
4. CI 中测试失败要能定位：保留请求响应日志，失败时输出实际与预期差异。

## 示例与操作

```
given()
  .contentType("application/json")
  .body(Map.of("email", "t" + System.currentTimeMillis() + "@test.local", "password", "Test!2345"))
.when()
  .post("/api/auth/register")
.then()
  .statusCode(200)
  .body("code", equalTo(0));
```

## 常见误区

把断言写成只校验 HTTP 200，业务错误码返回 200 时测试全部通过；用例依赖固定邮箱注册，第二次执行就因重复注册失败。

## 本章练习

为注册与登录接口设计一组自动化用例：正常注册、重复注册、弱密码、登录成功、登录失败，并保证可重复执行。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a3,'软件工程','软件测试','接口自动化测试');

-- 监督学习算法入门（intermediate · 中级）
insert into resources(teacher_id,category_id,direction_id,title,subject,type,level,estimated_minutes,learner_count,status,review_status,reviewed_at,lifecycle_status,description,content) values(47,2,7,'监督学习算法入门','机器学习','video','中级',36,0,1,'approved',now(),'active','从问题定义、特征工程到模型评估，走通一条完整且不自我欺骗的建模链路。','从问题定义、特征工程到模型评估，走通一条完整且不自我欺骗的建模链路。

## 课程章节
1. 问题定义与特征工程
2. 线性模型与决策树
3. 模型评估与调参

## 学习建议

建议按章顺序学习，每章先看视频建立直观印象，再读图文讲义把概念与操作对齐，最后完成章末练习。遇到报错时先读错误信息，再定位到具体代码行，不要凭猜测反复改动。');
set @rid := last_insert_id();
insert into courses(legacy_resource_id,teacher_id,title,subject,description) values(@rid,47,'监督学习算法入门','机器学习','从问题定义、特征工程到模型评估，走通一条完整且不自我欺骗的建模链路。');
set @cid := last_insert_id();
insert into course_learning_stages(resource_id,stage_code) values(@rid,'intermediate');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第1章 · 问题定义与特征工程','判断一个业务问题是否适合监督学习，并确定标签与评价指标。',1,'published');
set @ch1 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch1,'问题定义与特征工程 · 讲解视频','video',311,1,1,'published');
set @v1 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v1,'video','/uploads/1779430126093-录制_2026_05_20_11_19_28_246.mp4','问题定义与特征工程 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch1,'问题定义与特征工程','article',300,1,2,'published');
set @a1 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a1,'article','## 学习目标

判断一个业务问题是否适合监督学习，并确定标签与评价指标。

## 核心概念

1. 有明确标签才叫监督学习；回归预测连续值，分类预测离散类别。
2. 标签定义决定了模型能学什么，定义含糊时再好的算法也无效。
3. 特征必须在预测时刻可得，用未来信息构造特征会造成线上效果崩塌。
4. 类别不平衡时准确率会失真，应改用精确率、召回率或 F1。

## 示例与操作

```
目标：预测学生是否会完成课程。
标签：未来 7 天内完成度是否达到 100%。
可用特征：已学课时数、最近学习间隔、自测得分、学习时长。
禁用特征：结课时间（预测时不可得，属于数据泄漏）。
```

## 常见误区

把标签相关的字段当特征（如用“是否结课”预测“是否结课”），离线指标极高、上线立刻失效。

## 本章练习

为一个真实场景定义监督学习任务，写出标签定义、三个可用特征和一个必须排除的泄漏特征。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a1,'人工智能','机器学习','机器学习问题定义');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第2章 · 线性模型与决策树','理解两类基础模型的学习方式，能解释它们各自的适用边界。',2,'published');
set @ch2 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch2,'线性模型与决策树 · 讲解视频','video',311,1,1,'published');
set @v2 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v2,'video','/uploads/1779430126093-录制_2026_05_20_11_19_28_246.mp4','线性模型与决策树 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch2,'线性模型与决策树','article',300,1,2,'published');
set @a2 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a2,'article','## 学习目标

理解两类基础模型的学习方式，能解释它们各自的适用边界。

## 核心概念

1. 线性回归用特征的加权和拟合目标，损失是最小二乘，适合关系近似线性的场景。
2. 逻辑回归在线性输出上套 sigmoid 得到概率，用交叉熵训练，是分类的基线模型。
3. 决策树按信息增益或基尼系数选择分裂点，可解释性强但单棵树容易过拟合。
4. 随机森林通过自助采样与随机特征降低方差，通常比单棵树稳定得多。

## 示例与操作

```
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import RandomForestClassifier

baseline = LogisticRegression(max_iter=1000).fit(X_train, y_train)
stronger = RandomForestClassifier(n_estimators=200, random_state=42).fit(X_train, y_train)
```

## 常见误区

不做特征标准化直接喂给线性模型，量纲大的特征会主导结果；决策树不加深度限制，训练集准确率接近 100%、测试集很差。

## 本章练习

在同一份数据上训练逻辑回归与随机森林，比较两者的精确率与召回率，并说明差异原因。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a2,'人工智能','机器学习','线性模型与决策树');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第3章 · 模型评估与调参','用正确的切分方式和指标评估模型，避免用测试集反复调参。',3,'published');
set @ch3 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch3,'模型评估与调参 · 讲解视频','video',311,1,1,'published');
set @v3 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v3,'video','/uploads/1779430126093-录制_2026_05_20_11_19_28_246.mp4','模型评估与调参 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch3,'模型评估与调参','article',300,1,2,'published');
set @a3 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a3,'article','## 学习目标

用正确的切分方式和指标评估模型，避免用测试集反复调参。

## 核心概念

1. 训练集用于拟合、验证集用于选择超参数、测试集只在最后评估一次。
2. k 折交叉验证把数据分成 k 份轮流验证，评估结果更稳定，适合数据量有限的场景。
3. 网格搜索遍历超参数组合，随机搜索在参数空间大时更高效。
4. 数据泄漏的典型表现是离线指标异常高，需要检查特征构造与预处理是否在切分前完成。

## 示例与操作

```
from sklearn.model_selection import cross_val_score, GridSearchCV

scores = cross_val_score(model, X, y, cv=5, scoring="f1")
search = GridSearchCV(model, {"max_depth": [3, 5, 8]}, cv=5, scoring="f1").fit(X_train, y_train)
print(search.best_params_, search.best_score_)
```

## 常见误区

先对全量数据做标准化再切分，测试集信息泄漏进训练过程；用测试集反复调参，最终指标只是对测试集的过拟合。

## 本章练习

用 5 折交叉验证评估两个模型，再用网格搜索为决策树选择 max_depth，最后在测试集上报告一次最终指标。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a3,'人工智能','机器学习','模型评估');

-- Web 应用安全基础（foundation · 入门）
insert into resources(teacher_id,category_id,direction_id,title,subject,type,level,estimated_minutes,learner_count,status,review_status,reviewed_at,lifecycle_status,description,content) values(47,5,19,'Web 应用安全基础','网络安全','video','入门',36,0,1,'approved',now(),'active','认识常见攻击面，掌握注入、XSS 与会话安全的基本防御手段。','认识常见攻击面，掌握注入、XSS 与会话安全的基本防御手段。

## 课程章节
1. 常见攻击面与威胁建模
2. 注入与跨站脚本防护
3. 身份认证与会话安全

## 学习建议

建议按章顺序学习，每章先看视频建立直观印象，再读图文讲义把概念与操作对齐，最后完成章末练习。遇到报错时先读错误信息，再定位到具体代码行，不要凭猜测反复改动。');
set @rid := last_insert_id();
insert into courses(legacy_resource_id,teacher_id,title,subject,description) values(@rid,47,'Web 应用安全基础','网络安全','认识常见攻击面，掌握注入、XSS 与会话安全的基本防御手段。');
set @cid := last_insert_id();
insert into course_learning_stages(resource_id,stage_code) values(@rid,'foundation');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第1章 · 常见攻击面与威胁建模','能列出一个 Web 应用的输入点和信任边界，判断哪些位置最需要防护。',1,'published');
set @ch1 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch1,'常见攻击面与威胁建模 · 讲解视频','video',311,1,1,'published');
set @v1 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v1,'video','/uploads/1779430545143-demo-video.mp4','常见攻击面与威胁建模 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch1,'常见攻击面与威胁建模','article',300,1,2,'published');
set @a1 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a1,'article','## 学习目标

能列出一个 Web 应用的输入点和信任边界，判断哪些位置最需要防护。

## 核心概念

1. 攻击面是所有接受外部输入的位置：URL 参数、表单、请求头、上传文件、第三方回调。
2. 信任边界划分决定了在哪里做校验：浏览器端校验只提升体验，服务端校验才是安全边界。
3. 威胁建模按“资产-入口-威胁-对策”梳理，优先处理影响大且容易利用的风险。
4. 最小权限原则：数据库账号、接口权限、文件目录都只授予必需的范围。

## 示例与操作

```
资产：用户数据、课程内容、管理后台。
入口：登录表单、课程搜索、文件上传、支付回调。
威胁：撞库、SQL 注入、越权访问、恶意文件上传。
对策：限流与验证码、参数化查询、服务端鉴权、类型与大小白名单。
```

## 常见误区

只在前端做校验就认为安全，攻击者可以直接构造请求绕过页面；把管理接口靠“隐藏入口”保护，一旦路径泄露即失守。

## 本章练习

为一个课程平台画出信任边界，列出至少 5 个输入点及对应的主要威胁与防护措施。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a1,'网络安全','Web安全','Web 攻击面');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第2章 · 注入与跨站脚本防护','写出不会被注入的查询与输出代码，并解释参数化为什么有效。',2,'published');
set @ch2 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch2,'注入与跨站脚本防护 · 讲解视频','video',311,1,1,'published');
set @v2 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v2,'video','/uploads/1779430545143-demo-video.mp4','注入与跨站脚本防护 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch2,'注入与跨站脚本防护','article',300,1,2,'published');
set @a2 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a2,'article','## 学习目标

写出不会被注入的查询与输出代码，并解释参数化为什么有效。

## 核心概念

1. SQL 注入源于把用户输入拼进语句，参数化查询把语句结构与数据分离，从根本上阻断注入。
2. 存储型 XSS 把脚本存进数据库，每个访问者都会执行；反射型 XSS 通过链接诱导点击触发。
3. 输出编码要按上下文选择：HTML 文本、属性、JavaScript、URL 各有不同的转义规则。
4. 内容安全策略（CSP）限制可执行脚本的来源，是 XSS 失守后的第二道防线。

## 示例与操作

```
// 错误：字符串拼接
String sql = "select * from users where email=''" + email + "''";

// 正确：参数化
jdbcTemplate.queryForList(
    "select id,email from users where email=?", email);

// 前端不要用 innerHTML 渲染用户内容
node.textContent = userInput;
```

## 常见误区

用字符串替换过滤关键字（如删掉 select、union）当作防护，注释、大小写、编码变形都能绕过；把用户输入拼进 onclick 属性。

## 本章练习

找出项目里所有拼接 SQL 与使用 innerHTML 的位置，改造成参数化查询与 textContent，并用包含引号和脚本标签的输入验证。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a2,'网络安全','Web安全','注入与 XSS');
insert into course_chapters(course_id,title,description,sort_order,status) values(@cid,'第3章 · 身份认证与会话安全','设计一个能抵抗常见攻击的登录与会话方案。',3,'published');
set @ch3 := last_insert_id();
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch3,'身份认证与会话安全 · 讲解视频','video',311,1,1,'published');
set @v3 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,file_url,file_name,mime_type,transcoding_status,status) values(@v3,'video','/uploads/1779430545143-demo-video.mp4','身份认证与会话安全 · 演示讲解.mp4','video/mp4','ready',1);
insert into course_lessons(chapter_id,title,lesson_type,duration_seconds,free_preview,sort_order,status) values(@ch3,'身份认证与会话安全','article',300,1,2,'published');
set @a3 := last_insert_id();
insert into lesson_assets(lesson_id,asset_type,content_text,transcoding_status,status) values(@a3,'article','## 学习目标

设计一个能抵抗常见攻击的登录与会话方案。

## 核心概念

1. 密码必须加盐哈希存储，使用 bcrypt、scrypt 或 Argon2，不要用 MD5 或 SHA-1。
2. 会话 token 应随机生成、设置有效期、支持主动失效；放在 HttpOnly Cookie 可降低 XSS 窃取风险。
3. 登录接口需要限流与失败次数限制，防止暴力破解与撞库。
4. 越权分水平与垂直两类：改 URL 里的 id 访问他人数据属于水平越权，必须服务端逐次校验归属。

## 示例与操作

```
String hash = encoder.encode(rawPassword);        // BCrypt
boolean ok = encoder.matches(rawPassword, hash);

// 每次访问都要校验资源归属
if (!course.getTeacherId().equals(currentUserId)) {
    throw new BusinessException(403, "无权操作该课程");
}
```

## 常见误区

用固定 salt 或全局密钥哈希密码，一旦泄露可批量破解；只在列表接口做权限校验、详情接口直接按 id 返回数据，造成越权。

## 本章练习

检查登录与课程编辑接口：密码是否加盐哈希、token 是否可失效、编辑他人课程是否被拦截，并补齐缺失的校验。

## 小结

读完本章，请用三句话复述：这一节解决什么问题、关键步骤是哪几步、最容易出错的地方在哪里。如果某一步只能照着示例完成而说不清原因，建议回到核心概念部分重读，再自己动手改造一遍示例。','ready',1);
insert into lesson_knowledge_topics(lesson_id,category_name,direction_name,topic_title) values(@a3,'网络安全','Web安全','认证与会话');
