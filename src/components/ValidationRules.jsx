import Icon from './Icon.jsx';

const rules = [
  ['Unique SKU', 'A non-empty string, used only once.'],
  ['A product name', 'A string with more than whitespace.'],
  ['A positive price', 'A finite number greater than zero.'],
  ['Whole-number stock', 'A safe integer, zero or greater.'],
];

export default function ValidationRules() {
  return <aside id="rules" className="panel rules-panel" aria-labelledby="rules-title">
    <span className="rules-mark"><Icon name="shield" /></span>
    <p className="eyebrow">THE VALIDATION CHECKLIST</p>
    <h2 id="rules-title">Five fields.<br />Every product.</h2>
    <p className="rules-description">Start with an array of objects. Each product must pass these checks.</p>
    <ol className="rules-list">
      {rules.map(([title, description], index) => <li key={title}>
        <span className="rule-icon" aria-hidden="true">0{index + 1}</span><div><strong>{title}</strong><p>{description}</p></div>
      </li>)}
      <li><span className="rule-icon" aria-hidden="true">05</span><div><strong>An allowed category</strong>
        <div className="category-tags">{['pottery', 'textile', 'woodwork', 'metal'].map((category) => <span key={category}>{category}</span>)}</div>
      </div></li>
    </ol>
    <div className="rules-note"><Icon name="check" /><p>Only products that pass every check make it into your clean download.</p></div>
  </aside>;
}
