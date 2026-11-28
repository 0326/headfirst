/** Keep the exact JSON number tokens for source evidence, including trailing zeros. */
export function readScores(body: string, fields: readonly string[]) {
	const tokens = new WeakMap<object, Map<string, string>>();
	const document: unknown = JSON.parse(body, function (
		this: object,
		key: string,
		value: unknown,
		context?: { source?: string },
	) {
		if (typeof value === "number" && fields.includes(key) && context?.source) {
			const objectTokens = tokens.get(this) ?? new Map<string, string>();
			objectTokens.set(key, context.source);
			tokens.set(this, objectTokens);
		}
		return value;
	});
	return {
		document,
		scoreToken(row: object, field: string) {
			const token = tokens.get(row)?.get(field);
			if (token === undefined) throw new Error(`Missing source score token: ${field}`);
			return token;
		},
	};
}

export function sourceSlug(value: string): string {
	return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
