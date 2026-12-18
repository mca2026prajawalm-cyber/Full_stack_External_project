import Icon from './Icon.jsx';

export default function Header() {
  return <>
    <a className="skip-link" href="#main">Skip to validator</a>
    <header className="site-header">
      <div className="header-inner">
        <a className="brand" href="#main" aria-label="CATALOGCHECK home">
          <span className="brand-icon"><Icon name="check" /></span>
          <span>CATALOG<span className="brand-light">CHECK</span></span>
        </a>
        <nav aria-label="Main navigation">
          <a className="nav-link active" href="#main" aria-current="page">Validator</a>
          <a className="nav-link" href="#rules">Validation rules</a>
        </nav>
        <span className="workspace-label"><span className="small-dot" />Seller workspace</span>
      </div>
    </header>
  </>;
}
