/**
 * Editorial reference content (simulators comparison, glossary). Hand-curated
 * but versioned in-repo; the auto-ingested data lives in D1. Kept here so these
 * GEO-friendly pages render without a DB round-trip.
 */

export interface SimulatorEntry {
	name: string;
	org: string;
	license: string;
	speedNote: string;
	url: string;
	tags: string[];
}

export const SIMULATORS: SimulatorEntry[] = [
	{
		name: "Isaac Sim / Isaac Lab",
		org: "NVIDIA",
		license: "Proprietary (free)",
		speedNote: "GPU-accelerated PhysX; strong photoreal rendering.",
		url: "https://developer.nvidia.com/isaac/sim",
		tags: ["GPU", "photoreal", "Isaac Lab-Arena"],
	},
	{
		name: "Genesis",
		org: "Genesis-Embodied-AI",
		license: "Apache-2.0",
		speedNote: "Claims very high parallel throughput; verify against your setup.",
		url: "https://github.com/Genesis-Embodied-AI/Genesis",
		tags: ["fast", "differentiable", "open"],
	},
	{
		name: "MuJoCo",
		org: "Google DeepMind",
		license: "Apache-2.0",
		speedNote: "CPU-fast contact dynamics; the research workhorse.",
		url: "https://mujoco.org",
		tags: ["contact", "research", "open"],
	},
	{
		name: "Genie Sim",
		org: "AgiBot",
		license: "Open",
		speedNote: "Manipulation-focused; pairs with AgiBot datasets.",
		url: "https://github.com/AgibotTech/genie_sim",
		tags: ["manipulation", "open"],
	},
	{
		name: "SAPIEN",
		org: "UCSD / Hillbot",
		license: "MIT",
		speedNote: "Articulated-object physics; powers ManiSkill.",
		url: "https://sapien.ucsd.edu",
		tags: ["articulated", "ManiSkill", "open"],
	},
];

export interface GlossaryTerm {
	term: string;
	slug: string;
	definition: string;
	related?: string[];
}

export const GLOSSARY: GlossaryTerm[] = [
	{
		term: "VLA (Vision-Language-Action)",
		slug: "vla",
		definition:
			"A model class that maps visual observations and a language instruction directly to robot actions, e.g. π0, OpenVLA, GR00T.",
		related: ["policy", "embodiment"],
	},
	{
		term: "Sim-to-real gap",
		slug: "sim-to-real",
		definition:
			"The performance drop when a policy trained or evaluated in simulation is run on real hardware — often from ~95% in sim to ~60% in the real world.",
		related: ["vla", "benchmark"],
	},
	{
		term: "Embodiment",
		slug: "embodiment",
		definition:
			"The specific robot body (arm, humanoid, gripper) a policy controls. Cross-embodiment models aim to transfer across bodies.",
		related: ["vla"],
	},
	{
		term: "World model",
		slug: "world-model",
		definition:
			"A learned predictive model of environment dynamics used for planning or as a simulator, e.g. NVIDIA Cosmos.",
	},
	{
		term: "Policy",
		slug: "policy",
		definition:
			"A function mapping observations to actions. In robot learning, often a neural network trained via imitation or reinforcement learning.",
		related: ["vla"],
	},
	{
		term: "Benchmark",
		slug: "benchmark",
		definition:
			"A standardized evaluation suite (LIBERO, SimplerEnv, CALVIN, ManiSkill in sim; RoboArena, RoboChallenge in the real world). Scores across benchmarks are not directly comparable.",
		related: ["sim-to-real"],
	},
];
