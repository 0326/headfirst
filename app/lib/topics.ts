import type { NewsCategory } from "../../shared/schema";

export interface TopicFaq {
	q: string;
	a: string;
}

export interface TopicHub {
	slug: string;
	nameZh: string;
	nameEn: string;
	seoTitle: string;
	descriptionZh: string;
	summaryZh: string;
	summaryEn: string;
	audience: "consumer" | "industry" | "both";
	/** Keywords used to query D1 news_items & models dynamically. */
	keywords: string[];
	/** Optional news categories that also match this hub. */
	categories?: NewsCategory[];
	faqs: TopicFaq[];
}

/**
 * 12 Programmatic SEO + GEO Topic Hubs targeting high-intent Chinese & English
 * Embodied AI and Consumer Robotics queries across Google, Bing, Baidu, and AI search engines.
 */
export const TOPIC_HUBS: readonly TopicHub[] = [
	{
		slug: "humanoid-robots",
		nameZh: "人形机器人",
		nameEn: "Humanoid Robots",
		seoTitle: "人形机器人最新资讯、量产进展与评测 | 头号前沿",
		descriptionZh:
			"实时追踪全球人形机器人最新资讯、量产交付、真机测试与价格动态，涵盖特斯拉 Optimus、宇树 G1/H1、Figure、1X NEO 与智元机器人。",
		summaryZh:
			"人形机器人是具身智能最具代表性的通用硬件载体，正从实验室演示迈向工厂实训与家庭早期试用。头号前沿持续追踪全球头部厂商的本体升级、运动控制、量产成本与公开评测数据。",
		summaryEn:
			"Humanoid robots represent the flagship general-purpose embodiment of physical AI, transitioning from lab demos to factory pilots and early home trials.",
		audience: "both",
		keywords: ["人形机器人", "humanoid", "Optimus", "Unitree", "宇树", "Figure", "1X", "智元", "优必选", "Atlas", "Digit"],
		faqs: [
			{
				q: "目前有哪些已经开售或可体验的人形机器人？",
				a: "面向开发者与消费级尝鲜者，宇树 G1/R1、松延动力与 1X NEO 等已公布明确售价或开启早期预订；工厂与商业场景则以 Figure 02、Agility Digit、优必选 Walker S 与智元远征系列为主。",
			},
			{
				q: "人形机器人距离真正走进普通家庭还有多远？",
				a: "核心瓶颈在于灵巧手泛化操作、长时程家务成功率、端侧安全合规以及整机成本下探。当前多数家庭人形仍处于遥操作辅助或有限家务试点阶段。",
			},
		],
	},
	{
		slug: "consumer-robots",
		nameZh: "消费级与家用机器人",
		nameEn: "Consumer & Home Robots",
		seoTitle: "消费级与家用机器人新品、售价与上手评测 | 头号前沿",
		descriptionZh:
			"面向普通消费者的具身智能硬件指南：汇总家用机器人、机械臂扫地机、消费级机器狗、登山外骨骼与陪伴机器人的最新新品、价格与实测。",
		summaryZh:
			"消费级机器人是普通人最快触达具身智能的入口——从带折叠机械臂的旗舰扫地机器人、轻量级户外外骨骼，到消费级四足机器狗与桌面陪伴机器人，头号前沿每日筛选真实可买、可上手的产品进展与独立评测。",
		summaryEn:
			"Consumer robotics brings embodied AI into daily life through robotic-arm home cleaners, lightweight wearable exoskeletons, robot dogs, and companion robots.",
		audience: "consumer",
		keywords: ["消费级", "家用机器人", "扫地机器人", "陪伴机器人", "机器狗", "外骨骼", "home robot", "robot vacuum", "exoskeleton", "companion robot"],
		categories: ["consumer"],
		faqs: [
			{
				q: "普通消费者现在最值得关注的具身智能硬件有哪些？",
				a: "成熟度最高的是搭载机械臂的新一代旗舰扫地机器人与割草/泳池机器人，其次是千元至万元级的消费级户外助力外骨骼、四足机器狗以及 AI 语音视觉陪伴机器人。",
			},
			{
				q: "选购消费级机器人最应该看哪些指标？",
				a: "重点关注真实场景下的自主完成率（而非宣传片）、售后维护与耗材成本、本地隐私保护能力，以及是否有持续的 OTA 算法更新。",
			},
		],
	},
	{
		slug: "vla-models",
		nameZh: "VLA 具身大模型",
		nameEn: "VLA & World Models",
		seoTitle: "VLA 具身大模型、世界模型与真机榜单 | 头号前沿",
		descriptionZh:
			"追踪视觉-语言-动作（VLA）大模型与物理世界模型最新进展，涵盖 π0/π0.5、GR00T、Gemini Robotics、OpenVLA、Cosmos 及其真机与仿真榜单表现。",
		summaryZh:
			"VLA（Vision-Language-Action）模型与物理世界模型是具身智能的“大脑”，将多模态感知直接映射为连续机器人动作。头号前沿同步追踪主流开源/闭源 VLA 发布、训练范式与 RoboArena/RoboChallenge 真机榜单。",
		summaryEn:
			"Vision-Language-Action (VLA) models and physical world models form the cognitive core of embodied AI, mapping multimodal observations directly to robot control actions.",
		audience: "industry",
		keywords: ["VLA", "世界模型", "world model", "GR00T", "π0", "openpi", "OpenVLA", "Gemini Robotics", "Cosmos", "具身大模型"],
		categories: ["model"],
		faqs: [
			{
				q: "什么是 VLA（视觉-语言-动作）模型？",
				a: "VLA 是在视觉语言大模型基础上扩展出连续动作输出头的机器人策略模型，能够直接看懂相机画面、听懂自然语言指令并输出机械臂或人形机器人的关节控制轨迹。",
			},
			{
				q: "仿真榜单高分的 VLA 一定在真机上好用吗？",
				a: "不一定。仿真环境存在 Sim-to-Real 差距与捷径可解问题，因此在头号前沿的榜单页我们将真实世界榜单（RoboArena、RoboChallenge）与仿真榜单（LIBERO、SimplerEnv、CALVIN）明确分离对比。",
			},
		],
	},
	{
		slug: "dexterous-hands",
		nameZh: "灵巧手与本体硬件",
		nameEn: "Dexterous Hands & Hardware",
		seoTitle: "灵巧手、触觉传感器与机器人本体硬件进展 | 头号前沿",
		descriptionZh:
			"聚焦具身智能核心零部件与硬件突破：多自由度灵巧手、电子皮肤与视触觉传感器、行星滚柱丝杠、关节模组与端侧算力芯片。",
		summaryZh:
			"“手”的精细操作能力决定了机器人能否真正替代人类完成复杂劳动。本专题汇总全球多指灵巧手、视触觉传感器、高功率密度执行器与端侧机器人芯片的一线工程进展。",
		summaryEn:
			"Multi-finger dexterous hands, tactile sensing, high-torque actuators, and edge compute modules define the physical ceiling of modern robots.",
		audience: "industry",
		keywords: ["灵巧手", "触觉", "执行器", "关节", "dexterous", "tactile", "actuator", "sensor", "end-effector"],
		categories: ["hardware"],
		faqs: [
			{
				q: "为什么灵巧手被称为人形机器人最难攻克的硬件？",
				a: "灵巧手需要在极小空间内集成十余至二十余个自由度、驱动电机、传动机构与触觉传感，同时兼顾负载能力、耐用度、柔顺力控与量产成本。",
			},
		],
	},
	{
		slug: "unitree",
		nameZh: "宇树科技 Unitree",
		nameEn: "Unitree Robotics",
		seoTitle: "宇树科技（Unitree）最新动态、G1/H1/Go2 资讯与开源生态 | 头号前沿",
		descriptionZh:
			"实时汇总宇树科技（Unitree Robotics）最新新闻、G1/H1/R1 人形机器人、Go2 消费级机器狗发售动态以及 Unitree RL 开源代码更新。",
		summaryZh:
			"宇树科技凭借高性价比四足机器狗 Go2 与人形机器人 G1/H1 成为全球出货量与关注度领先的具身硬件厂商之一。本专题持续追踪宇树新品发布、公开实测、商业应用与开源强化学习工具链。",
		summaryEn:
			"Unitree Robotics leads global shipments in accessible quadrupeds (Go2) and humanoid platforms (G1, H1), spanning both consumer/developer hardware and open-source RL stacks.",
		audience: "both",
		keywords: ["宇树", "Unitree", "G1", "H1", "Go2"],
		faqs: [
			{
				q: "宇树机器人主要覆盖哪些消费与行业产品线？",
				a: "消费与开发者端以四足机器狗 Go2 和紧凑型人形机器人 G1 为主；行业与科研端则覆盖工业级四足 B2 及全尺寸通用人形 H1 系列。",
			},
		],
	},
	{
		slug: "agibot",
		nameZh: "智元机器人 AgiBot",
		nameEn: "AgiBot",
		seoTitle: "智元机器人（AgiBot）最新新闻、开源数据集与量产进展 | 头号前沿",
		descriptionZh:
			"追踪智元机器人（AgiBot）远征与灵犀系列新品、百万真机开源数据集 AgiBot World、Genie Sim 仿真平台与商业落地进展。",
		summaryZh:
			"智元机器人（AgiBot）构建了从人形本体（远征/灵犀）、具身大模型、Genie Sim 仿真器到百万级真机数据集 AgiBot World 的全栈具身生态。",
		summaryEn:
			"AgiBot combines humanoid hardware with large-scale real-world datasets (AgiBot World) and simulation tooling (Genie Sim).",
		audience: "industry",
		keywords: ["智元", "AgiBot", "AgiBot World", "Genie Sim", "远征", "灵犀"],
		faqs: [
			{
				q: "AgiBot World 数据集对具身智能研发有什么价值？",
				a: "AgiBot World 提供了覆盖家居、餐饮、工业与办公等多场景的大规模真机双臂操作轨迹，是国内最具代表性的开源具身预训练数据基座之一。",
			},
		],
	},
	{
		slug: "tesla-optimus",
		nameZh: "特斯拉 Optimus",
		nameEn: "Tesla Optimus",
		seoTitle: "特斯拉 Optimus（擎天柱）人形机器人最新进展与量产时间表 | 头号前沿",
		descriptionZh:
			"持续追踪特斯拉 Optimus（擎天柱）人形机器人最新演示、灵巧手迭代、工厂部署、端到端神经网络进展与商业化时间表。",
		summaryZh:
			"特斯拉 Optimus 依托车端 FSD 端到端视觉与大规模制造供应链，是全球最具市场风向标意义的人形机器人项目。头号前沿过滤炒作传闻，仅保留一手进展与权威媒体核实报道。",
		summaryEn:
			"Tesla Optimus leverages FSD end-to-end neural stacks and automotive-scale manufacturing, serving as a global bellwether for humanoid robotics.",
		audience: "both",
		keywords: ["Optimus", "擎天柱", "Tesla", "特斯拉"],
		faqs: [
			{
				q: "特斯拉 Optimus 目前处于什么阶段？",
				a: "Optimus 正处于灵巧手自由度升级、特斯拉自家工厂产线试运行与小批量试产爬坡阶段，外部面向普通消费者的正式交付时间仍取决于量产良率与安全验证。",
			},
		],
	},
	{
		slug: "figure-ai",
		nameZh: "Figure AI",
		nameEn: "Figure AI",
		seoTitle: "Figure AI 最新新闻、Helix VLA 与人形机器人商业部署 | 头号前沿",
		descriptionZh:
			"追踪 Figure AI 人形机器人、自研 Helix 视觉-语言-动作（VLA）模型、汽车工厂部署进展与行业合作动态。",
		summaryZh:
			"Figure AI 主打自研全栈人形硬件与 Helix 端到端 VLA 控制模型，率先在宝马工厂产线与家庭双机协作场景展示多任务泛化能力。",
		summaryEn:
			"Figure AI pairs vertically integrated humanoid hardware with its Helix VLA model for industrial manufacturing and household manipulation.",
		audience: "industry",
		keywords: ["Figure", "Figure AI", "Figure 02", "Figure 03", "Helix"],
		faqs: [
			{
				q: "Figure AI 的 Helix 模型有什么特点？",
				a: "Helix 是 Figure 自研的通用 VLA 架构，将高层语义推理与高频底层全身/双臂控制解耦协同，支持两台人形机器人实时协作整理未见过的日常物品。",
			},
		],
	},
	{
		slug: "physical-intelligence",
		nameZh: "Physical Intelligence",
		nameEn: "Physical Intelligence (π)",
		seoTitle: "Physical Intelligence（π0 / π0.5）最新研究与开源进展 | 头号前沿",
		descriptionZh:
			"聚焦 Physical Intelligence（π）通用机器人基础模型 π0、π0.5、openpi 开源权重及真机泛化实验进展。",
		summaryZh:
			"Physical Intelligence（π）专注打造跨本体通用机器人基础模型，其发布的 π0 与 π0.5 在家庭开放环境泛化与叠衣/收拾餐桌等长程灵巧操作中树立了行业标杆。",
		summaryEn:
			"Physical Intelligence builds generalist robot foundation models (π0, π0.5) and open weights (openpi) setting benchmarks in open-world household manipulation.",
		audience: "industry",
		keywords: ["Physical Intelligence", "π0", "pi0", "openpi"],
		faqs: [
			{
				q: "开发者可以免费使用 Physical Intelligence 的模型吗？",
				a: "可以，Physical Intelligence 在 GitHub 开源了 openpi 代码库与多款预训练权重，开发者可基于自己的双臂或移动操作平台进行微调。",
			},
		],
	},
	{
		slug: "exoskeleton",
		nameZh: "消费级外骨骼",
		nameEn: "Wearable Exoskeletons",
		seoTitle: "消费级外骨骼机器人新品、登山助行与评测资讯 | 头号前沿",
		descriptionZh:
			"追踪消费级可穿戴外骨骼机器人最新产品、重量与续航评测、登山徒步与银发助行落地进展。",
		summaryZh:
			"轻量化消费级外骨骼正从医疗康复走向大众户外登山与日常助老场景。依托 AI 步态预测与轻质碳纤维执行器，如今已出现重量不到 2 公斤、售价下探至数千元级的量产消费产品。",
		summaryEn:
			"Lightweight consumer exoskeletons combine AI gait prediction with compact actuators for outdoor hiking assistance and everyday mobility support.",
		audience: "consumer",
		keywords: ["外骨骼", "exoskeleton", "exosuit", "助行"],
		faqs: [
			{
				q: "消费级外骨骼一般能减轻多少体力消耗？",
				a: "主流消费级髋部/腿部外骨骼在爬坡与长距离徒步中通常可降低约 15%–30% 的下肢代谢能耗，同时已开始广泛用于景区租赁与银发助行。",
			},
		],
	},
	{
		slug: "robot-dogs",
		nameZh: "四足机器狗",
		nameEn: "Quadruped Robot Dogs",
		seoTitle: "四足机器狗新品、消费级评测与行业巡检应用 | 头号前沿",
		descriptionZh:
			"汇总四足机器狗最新资讯，包括宇树 Go2/B2、波士顿动力 Spot 及消费级伴随机器狗的价格、玩法评测与巡检落地。",
		summaryZh:
			"四足机器狗兼具出色的全地形通过性与成熟供应链，是当前最先在消费玩乐、开发者科研与电力/安防巡检三大市场同时实现规模出货的具身形态。",
		summaryEn:
			"Quadruped robot dogs combine rugged mobility with mature supply chains, leading shipments across consumer companions, developer kits, and industrial inspection.",
		audience: "both",
		keywords: ["机器狗", "四足", "quadruped", "robot dog", "Spot", "Go2"],
		faqs: [
			{
				q: "消费级机器狗现在能做什么？",
				a: "支持自主避障跟随、语音大模型对话互动、视觉巡家、载物伴跑以及二次编程开发，已成为科技爱好者最易上手的具身智能硬件之一。",
			},
		],
	},
	{
		slug: "home-arm-vacuums",
		nameZh: "机械臂扫地机器人",
		nameEn: "Robotic-Arm Home Cleaners",
		seoTitle: "机械臂扫地机器人与家庭具身清洁新品评测 | 头号前沿",
		descriptionZh:
			"追踪搭载仿生机械臂的新一代扫地机器人与家庭清洁具身硬件，覆盖石头、追觅、科沃斯等品牌新品发布与真实居家评测。",
		summaryZh:
			"当扫地机器人长出“手”——通过折叠仿生机械臂自主拾取袜子、拖鞋与纸团，家庭清洁电器正式迈入具身操作时代。本专题汇总各大厂商新品、技术路线与真实家庭实测。",
		summaryEn:
			"Adding foldable robotic arms to flagship robot vacuums marks the first mass-market wave of home manipulation, enabling autonomous object pickup alongside floor cleaning.",
		audience: "consumer",
		keywords: ["扫地机器人", "机械臂", "石头科技", "追觅", "科沃斯", "Roborock", "Dreame", "Ecovacs", "robot vacuum"],
		faqs: [
			{
				q: "带机械臂的扫地机器人真的实用吗？",
				a: "当前第一代折叠机械臂已能可靠抓取 300 克以内的袜子、拖鞋与纸巾等轻量障碍物，核心价值在于减少清扫前的人工“先收拾地面”步骤，但抓取速度与复杂物品泛化仍在快速迭代。",
			},
		],
	},
];

export function getTopicHub(slug: string): TopicHub | undefined {
	return TOPIC_HUBS.find((t) => t.slug === slug);
}

/** Find up to `limit` topic hubs relevant to a news item based on entities/tags/title. */
export function matchTopicsForText(text: string, limit = 3): TopicHub[] {
	const lower = text.toLowerCase();
	const matched: TopicHub[] = [];
	for (const topic of TOPIC_HUBS) {
		if (topic.keywords.some((kw) => lower.includes(kw.toLowerCase()))) {
			matched.push(topic);
			if (matched.length >= limit) break;
		}
	}
	return matched;
}
