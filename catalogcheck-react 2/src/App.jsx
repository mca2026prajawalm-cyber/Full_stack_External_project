import useCatalogue from './hooks/useCatalogue.js';
import Header from './components/Header.jsx';
import CatalogueEditor from './components/CatalogueEditor.jsx';
import ValidationRules from './components/ValidationRules.jsx';
import ValidationReport from './components/ValidationReport.jsx';
import ValidationHistory from './components/ValidationHistory.jsx';

export default function App() {
  const catalogue = useCatalogue();
  return <>
    <Header />
    <main id="main" className="page-shell">
      <section className="intro" aria-labelledby="page-title">
        <div><p className="eyebrow">PRODUCT CATALOGUE VALIDATOR</p>
          <h1 id="page-title">Good data. <span>Ready to list.</span></h1>
          <p className="intro-description">Check your product JSON, find every issue, and export a clean catalogue.</p>
        </div>
        <div className="intro-note"><span className="note-number">01 / 02</span><p>Validate your catalogue.<br /><strong>Make every product count.</strong></p></div>
      </section>
      <div className="workspace-grid"><CatalogueEditor catalogue={catalogue} /><ValidationRules /></div>
      <ValidationReport report={catalogue.report} requestError={catalogue.requestError} busy={catalogue.busy} onDownload={catalogue.download} />
      <ValidationHistory refreshKey={catalogue.report?.historyId ?? 0} />
      <footer className="page-footer"><span><strong>CATALOGCHECK</strong><span className="footer-divider">/</span>Catalogue quality, made clear.</span><span>Full Stack Web Development · Case Study 44</span></footer>
    </main>
  </>;
}
