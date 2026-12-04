import { inferLearningStage } from "./learningStages";

export const subjects = [
  "Java",
  "C#",
  "Python",
  "数据库",
  "前端开发",
  "软件测试",
  "机器学习",
  "深度学习",
  "自然语言处理",
  "计算机视觉",
  "Hadoop",
  "Spark",
  "数据仓库",
  "数据可视化",
  "Linux",
  "Docker",
  "Kubernetes",
  "微服务",
  "Web安全",
  "密码学",
  "网络协议安全",
  "安全运维",
  "移动开发",
  "物联网",
  "嵌入式开发"
];

export const knowledgeCategories = [
  {
    label: "软件工程",
    value: "software_engineering",
    description: "面向软件项目开发、测试、协作和交付的综合学习大类。",
    children: [
      {
        label: "Java",
        value: "java",
        children: [
          "Java基础",
          "数据类型与变量",
          "流程控制",
          "面向对象",
          "集合框架",
          "异常处理",
          "IO流",
          "多线程",
          "JDBC",
          "Maven",
          "Spring",
          "Spring MVC",
          "Spring Boot",
          "MyBatis Plus"
        ].map(categoryLeaf)
      },
      {
        label: "Python",
        value: "python",
        children: [
          "Python基础",
          "数据类型",
          "函数",
          "面向对象",
          "文件处理",
          "异常处理",
          "爬虫基础",
          "Flask",
          "Django",
          "数据分析",
          "自动化脚本"
        ].map(categoryLeaf)
      },
      {
        label: "C#",
        value: "csharp",
        children: [
          "C#基础",
          "面向对象",
          "集合",
          "LINQ",
          "WinForms",
          "WPF",
          "ASP.NET",
          ".NET Core"
        ].map(categoryLeaf)
      },
      {
        label: "前端开发",
        value: "frontend",
        children: [
          "HTML",
          "CSS",
          "JavaScript",
          "TypeScript",
          "DOM",
          "Ajax",
          "Axios",
          "Vue",
          "React",
          "Vite",
          "Element Plus"
        ].map(categoryLeaf)
      },
      {
        label: "数据库",
        value: "database",
        children: [
          "SQL基础",
          "MySQL",
          "表设计",
          "索引",
          "事务",
          "锁机制",
          "Redis",
          "MongoDB",
          "数据库优化"
        ].map(categoryLeaf)
      },
      {
        label: "软件测试",
        value: "software_testing",
        children: ["测试基础", "单元测试", "接口测试", "自动化测试", "性能测试", "测试报告"].map(
          categoryLeaf
        )
      }
    ]
  },
  {
    label: "人工智能",
    value: "ai",
    description: "从机器学习、深度学习到自然语言处理和视觉任务的学习大类。",
    children: [
      {
        label: "机器学习",
        value: "machine_learning",
        children: ["线性回归", "逻辑回归", "决策树", "随机森林", "SVM", "KNN", "模型评估"].map(
          categoryLeaf
        )
      },
      {
        label: "深度学习",
        value: "deep_learning",
        children: ["神经网络", "CNN", "RNN", "LSTM", "Transformer", "PyTorch"].map(categoryLeaf)
      },
      {
        label: "自然语言处理",
        value: "nlp",
        children: ["分词", "文本分类", "词向量", "BERT", "GPT", "大语言模型"].map(categoryLeaf)
      },
      {
        label: "计算机视觉",
        value: "computer_vision",
        children: ["图像处理", "图像分类", "目标检测", "图像分割", "OpenCV"].map(categoryLeaf)
      }
    ]
  },
  {
    label: "大数据",
    value: "big_data",
    description: "围绕数据采集、存储、计算、建模和可视化的学习大类。",
    children: [
      {
        label: "Hadoop",
        value: "hadoop",
        children: ["HDFS", "MapReduce", "YARN"].map(categoryLeaf)
      },
      {
        label: "Spark",
        value: "spark",
        children: ["Spark Core", "Spark SQL", "Spark Streaming", "MLlib"].map(categoryLeaf)
      },
      {
        label: "数据仓库",
        value: "data_warehouse",
        children: ["Hive", "数据建模", "ETL", "OLAP"].map(categoryLeaf)
      },
      {
        label: "数据可视化",
        value: "data_visualization",
        children: ["ECharts", "图表设计", "数据看板", "报表分析"].map(categoryLeaf)
      }
    ]
  },
  {
    label: "云计算",
    value: "cloud_computing",
    description: "面向 Linux、容器、集群编排和云原生服务治理的学习大类。",
    children: [
      {
        label: "Linux",
        value: "linux",
        children: ["常用命令", "文件权限", "Shell脚本", "进程管理"].map(categoryLeaf)
      },
      {
        label: "Docker",
        value: "docker",
        children: ["镜像", "容器", "Dockerfile", "Docker Compose", "容器部署"].map(categoryLeaf)
      },
      {
        label: "Kubernetes",
        value: "kubernetes",
        children: ["Pod", "Service", "Deployment", "ConfigMap", "Ingress"].map(categoryLeaf)
      },
      {
        label: "微服务",
        value: "microservices",
        children: ["服务注册", "服务发现", "网关", "配置中心", "分布式事务"].map(categoryLeaf)
      }
    ]
  },
  {
    label: "网络安全",
    value: "cyber_security",
    description: "覆盖 Web 安全、密码学、协议安全和安全运维的学习大类。",
    children: [
      {
        label: "Web安全",
        value: "web_security",
        children: ["SQL注入", "XSS", "CSRF", "文件上传漏洞", "权限绕过"].map(categoryLeaf)
      },
      {
        label: "密码学",
        value: "cryptography",
        children: ["对称加密", "非对称加密", "哈希算法", "数字签名"].map(categoryLeaf)
      },
      {
        label: "网络协议安全",
        value: "network_protocol_security",
        children: ["TCP/IP", "HTTP", "HTTPS", "DNS", "防火墙"].map(categoryLeaf)
      },
      {
        label: "安全运维",
        value: "security_ops",
        children: ["日志分析", "入侵检测", "漏洞扫描", "应急响应"].map(categoryLeaf)
      }
    ]
  },
  {
    label: "移动与物联网",
    value: "mobile_iot",
    description: "面向移动应用、设备通信、边缘计算和嵌入式开发的学习大类。",
    children: [
      {
        label: "移动开发",
        value: "mobile_development",
        children: ["Android基础", "Kotlin", "Flutter", "小程序开发", "移动端适配"].map(categoryLeaf)
      },
      {
        label: "物联网",
        value: "iot",
        children: ["传感器", "MQTT", "设备通信", "边缘计算", "智能硬件"].map(categoryLeaf)
      },
      {
        label: "嵌入式开发",
        value: "embedded",
        children: ["C语言", "单片机", "STM32", "串口通信", "RTOS"].map(categoryLeaf)
      }
    ]
  }
];

export const graphSubtopicMap = {
  Java基础: ["变量与类型", "流程控制", "异常处理"],
  "数据类型与变量": ["基本类型", "引用类型", "类型转换", "变量作用域"],
  流程控制: ["条件分支", "循环结构", "跳转语句", "流程图设计"],
  面向对象: ["类与对象", "封装继承", "接口多态"],
  集合框架: ["List 与 Set", "Map 使用", "遍历与排序", "泛型集合"],
  IO流: ["字节流", "字符流", "缓冲流", "文件复制"],
  多线程: ["线程创建", "线程同步", "线程池", "并发安全"],
  JDBC: ["连接数据库", "PreparedStatement", "结果集处理", "事务提交"],
  "Spring Boot": [
    "项目结构",
    "配置文件",
    "Controller",
    "Service",
    "Mapper",
    "依赖注入",
    "REST API",
    "拦截器",
    "统一异常处理",
    "项目部署"
  ],
  "C#基础": ["语法基础", "类型系统", "异常处理"],
  WinForms: ["窗体控件", "事件处理", "数据绑定"],
  "ASP.NET Core": ["路由中间件", "控制器", "依赖注入"],
  "Entity Framework": ["实体映射", "LINQ 查询", "迁移管理"],
  Python基础: ["数据类型", "函数模块", "异常处理"],
  数据分析: ["数据读取", "清洗转换", "统计分析"],
  网络爬虫: ["请求解析", "页面提取", "反爬处理"],
  Flask: ["路由视图", "模板渲染", "接口开发"],
  MySQL: ["表结构设计", "查询语句", "索引设计"],
  Redis: ["数据结构", "缓存策略", "过期淘汰"],
  SQL优化: ["执行计划", "慢查询", "索引调优"],
  数据库事务: ["事务隔离", "锁机制", "一致性"],
  "HTML/CSS": ["语义结构", "盒模型", "响应式布局"],
  JavaScript: ["作用域", "异步编程", "DOM 操作"],
  React: ["组件拆分", "状态管理", "接口请求"],
  Vue: ["模板指令", "响应式", "组件通信"],
  机器学习: ["特征工程", "模型训练", "效果评估"],
  深度学习: ["神经网络", "反向传播", "模型调参"],
  自然语言处理: ["文本预处理", "向量表示", "分类生成"],
  推荐系统: ["用户画像", "召回排序", "效果评估"],
  Dockerfile: ["基础镜像", "构建步骤", "多阶段构建", "镜像优化"],
  "SQL注入": ["注入原理", "联合查询", "盲注", "参数化防护"],
  MQTT: ["主题订阅", "消息发布", "QoS等级", "设备连接"]
};

export function categoryLeaf(label) {
  return { label, value: label.toLowerCase().replace(/[^a-z0-9]+/g, "_") || label };
}

export function graphSubtopics(label) {
  const base = graphSubtopicMap[label] || ["核心概念", "操作流程", "实战练习"];
  return [...base, "常见错误", "案例练习"];
}

export function normalizeCategoryTree(items = []) {
  return items
    .map((item) => ({
      label: item.label || item.name || item.title,
      value: item.value || item.code || item.label || item.name || item.title,
      description: item.description,
      learningStage:
        item.learningStage || inferLearningStage(item.label || item.name || item.title),
      children: Array.isArray(item.children) ? normalizeCategoryTree(item.children) : []
    }))
    .filter((item) => item.label);
}

export function findCategoryPath(label, tree = knowledgeCategories, prefix = []) {
  for (const item of tree) {
    const path = [...prefix, item.label];
    if (item.label === label) return path;
    const found = findCategoryPath(label, item.children || [], path);
    if (found) return found;
  }
  return null;
}

export function findCategoryByPath(path = [], tree = knowledgeCategories) {
  let list = tree;
  let current = null;
  for (const label of path) {
    current = list.find((item) => item.label === label);
    if (!current) return null;
    list = current.children || [];
  }
  return current;
}

export function flattenCategoryMatches(item, text, path = []) {
  const currentPath = [...path, item.label];
  const ownMatch = item.label.toLowerCase().includes(text);
  const childMatches = (item.children || []).flatMap((child) =>
    flattenCategoryMatches(child, text, currentPath)
  );
  if (ownMatch && path.length) {
    return [{ title: item.label, path: currentPath, subjectRef: item.label }, ...childMatches];
  }
  return childMatches;
}

export function catalogFromCategories(tree = knowledgeCategories, keyword = "") {
  const text = keyword.trim().toLowerCase();
  return tree
    .map((category) => {
      const children = category.children || [];
      const nodes = text
        ? category.label.toLowerCase().includes(text)
          ? children.map((child) => ({
              title: child.label,
              path: [category.label, child.label],
              subjectRef: child.label
            }))
          : flattenCategoryMatches(category, text)
        : children.map((child) => ({
            title: child.label,
            path: [category.label, child.label],
            subjectRef: child.label
          }));
      return {
        name: category.label,
        description: category.description,
        path: [category.label],
        nodes
      };
    })
    .filter((item) => !text || item.name.toLowerCase().includes(text) || item.nodes.length);
}

export const ALL_CATEGORIES_LABEL = "全部大类";

export const ALL_CATEGORIES_PATH = [];

export function buildCategoryGraph(path, tree) {
  const current = path.length
    ? findCategoryByPath(path, tree) || tree[0] || knowledgeCategories[0]
    : {
        label: ALL_CATEGORIES_LABEL,
        children: tree,
        description: "选择一个大类，查看它的学习方向和知识点。"
      };
  const rootId = `${current.label}-root`;
  const children =
    path.length >= 3
      ? graphSubtopics(current.label).map((label) => ({ label, children: [] }))
      : current.children || [];
  const type = ["category", "direction", "knowledge"][path.length] || "point";
  const nodes = [
    {
      id: rootId,
      label: current.label,
      type: "root",
      description: current.description
    }
  ];
  const links = [];
  children.forEach((child, index) => {
    const id = `${current.label}-${index}`;
    nodes.push({
      id,
      label: child.label,
      type,
      level: Math.max(1, path.length),
      path: type === "point" ? path : [...path, child.label],
      subjectRef: child.label,
      description:
        type === "category"
          ? child.description
          : type === "point"
            ? `${child.label} 是 ${current.label} 的详细学习点。`
            : `${child.label} 是 ${current.label} 下的${type === "direction" ? "学习方向" : "知识小类"}。`
    });
    links.push({ source: rootId, target: id, type: "包含" });
  });
  return {
    source: ["overview", "category", "direction"][path.length] || "topic",
    nodes,
    links,
    path
  };
}

export const fallbackCatalog = catalogFromCategories(knowledgeCategories);
