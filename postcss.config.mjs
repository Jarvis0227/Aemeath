import postcssImport from 'postcss-import';
import postcssNesting from 'postcss-nesting';

// Typography emits [class~="not-prose"] * inside :where(). Matching the
// same class directly lets the browser ignore unrelated class changes on
// ancestors, including the document-wide Swup animation flags.
const scopeTypography = {
    postcssPlugin: 'scope-typography-invalidation',
    Rule(rule) {
        if (!rule.selector.includes('not-prose')) return;
        rule.selector = rule.selector.replace(/\[class~=(?:"not-prose"|'not-prose'|not-prose)\]/g, '.not-prose');
    },
};

export default {
    plugins: [postcssImport(), postcssNesting(), scopeTypography],
};
