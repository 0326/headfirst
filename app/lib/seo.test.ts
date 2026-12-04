import { describe, expect, it } from "vitest";
import { publicPageUrls, publicRedirectTarget } from "./seo";

describe("public URL canonicalization", () => {
	it("keeps only an explicit English language variant and strips trailing slashes", () => {
		expect(publicPageUrls("/datasets/", "?robot=arm&lang=en&utm_source=feed")).toEqual({
			primary: "https://headfirst.tech/datasets",
			english: "https://headfirst.tech/datasets?lang=en",
			canonical: "https://headfirst.tech/datasets?lang=en",
		});
		expect(publicPageUrls("/", "?lang=zh&q=robot").canonical).toBe("https://headfirst.tech/");
	});

	it("consolidates host, scheme and trailing slash without removing user filters", () => {
		expect(publicRedirectTarget("http://www.headfirst.tech/datasets/?robot=arm&lang=en", "GET"))
			.toBe("https://headfirst.tech/datasets?robot=arm&lang=en");
		expect(publicRedirectTarget("https://headfirst.tech/datasets/", "HEAD"))
			.toBe("https://headfirst.tech/datasets");
		expect(publicRedirectTarget("https://headfirst.tech/datasets", "GET")).toBeNull();
	});

	it("does not redirect writes or development hosts, or let the path set the host", () => {
		expect(publicRedirectTarget("http://www.headfirst.tech/admin/", "POST")).toBeNull();
		expect(publicRedirectTarget("http://localhost:5173/datasets/", "GET")).toBeNull();
		expect(publicRedirectTarget("http://www.headfirst.tech//example.org/", "GET"))
			.toBe("https://headfirst.tech//example.org");
	});
});
