import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { StepStatus, WorkflowStatus } from './shared/types';

export type Language = 'en' | 'kn' | 'hi';

type TranslationKey =
  | 'nav.overview'
  | 'nav.new_request'
  | 'nav.workflows'
  | 'nav.audit_logs'
  | 'nav.policies'
  | 'nav.insights'
  | 'role.active'
  | 'role.admin'
  | 'role.requestor'
  | 'role.approver'
  | 'role.reset'
  | 'role.resetting'
  | 'field.raw_request'
  | 'field.raw_placeholder'
  | 'field.analyze_ai'
  | 'field.parse_rules'
  | 'field.extracted'
  | 'field.title'
  | 'field.department'
  | 'field.cost_center'
  | 'field.estimated_cost'
  | 'field.quantity'
  | 'field.vendor'
  | 'field.needed_by'
  | 'field.category'
  | 'field.priority'
  | 'field.urgency'
  | 'field.justification'
  | 'field.sensitive'
  | 'field.submit'
  | 'field.submitting'
  | 'field.complete'
  | 'field.analyzing'
  | 'field.placeholder_department'
  | 'field.placeholder_cost_center'
  | 'field.placeholder_cost'
  | 'field.placeholder_quantity'
  | 'field.placeholder_vendor'
  | 'field.placeholder_urgency'
  | 'field.placeholder_justification'
  | 'error.complete'
  | 'error.network'
  | 'status.approved'
  | 'status.in_review'
  | 'status.info_needed'
  | 'status.blocked_policy'
  | 'status.rejected'
  | 'status.draft_incomplete'
  | 'step.pending'
  | 'step.waiting_human'
  | 'step.completed'
  | 'step.escalated_backup'
  | 'step.skipped_fasttrack'
  | 'step.rejected'
  | 'step.info_requested'
  | 'step.blocked';

const translations: Record<Language, Record<TranslationKey, string>> = {
  en: {
    'nav.overview': 'Overview',
    'nav.new_request': 'New Request',
    'nav.workflows': 'Workflows',
    'nav.audit_logs': 'Audit Logs',
    'nav.policies': 'Policies & Team',
    'nav.insights': 'Insights',
    'role.active': 'Active Role',
    'role.admin': 'Full visibility across all requests & rules.',
    'role.requestor': 'Scoped to requests submitted by you.',
    'role.approver': 'Scoped to requests routed to your queue.',
    'role.reset': 'Reset Demo Data',
    'role.resetting': 'Resetting...',
    'field.raw_request': 'Natural-language request text',
    'field.raw_placeholder': 'Paste an email request describing what you need, department, cost estimate, vendor, and target date...',
    'field.analyze_ai': 'Analyze with AI',
    'field.parse_rules': 'Parse with Rules',
    'field.extracted': 'Extracted Details',
    'field.title': 'Request Title',
    'field.department': 'Department',
    'field.cost_center': 'Cost Center',
    'field.estimated_cost': 'Estimated Cost (INR)',
    'field.quantity': 'Quantity',
    'field.vendor': 'Vendor Name',
    'field.needed_by': 'Needed-by Date',
    'field.category': 'Category',
    'field.priority': 'Priority',
    'field.urgency': 'Urgency Justification',
    'field.justification': 'Business Justification',
    'field.sensitive': 'Touches sensitive data, production credentials, or external security audit (POL-SEC-05)',
    'field.submit': 'Submit Workflow',
    'field.submitting': 'Submitting...',
    'field.complete': 'Complete all required fields flagged by POL-CMP-01 before submitting.',
    'field.analyzing': 'Analyzing...',
    'field.placeholder_department': 'e.g. HR & People',
    'field.placeholder_cost_center': 'e.g. CC-HR-2026-Q1',
    'field.placeholder_cost': 'e.g. 195000',
    'field.placeholder_quantity': 'e.g. 10',
    'field.placeholder_vendor': 'e.g. WorkNest Interiors',
    'field.placeholder_urgency': 'Explain operational impact if delayed',
    'field.placeholder_justification': 'Concise reason for this spend or capacity request...',
    'error.complete': 'Complete all required fields flagged by POL-CMP-01 before submitting.',
    'error.network': 'Network error while submitting workflow.',
    'status.approved': 'Approved',
    'status.in_review': 'In Review',
    'status.info_needed': 'Info Needed',
    'status.blocked_policy': 'Policy Blocked',
    'status.rejected': 'Rejected',
    'status.draft_incomplete': 'Draft Incomplete',
    'step.pending': 'Pending',
    'step.waiting_human': 'Waiting',
    'step.completed': 'Completed',
    'step.escalated_backup': 'Backup Escalated',
    'step.skipped_fasttrack': 'Skipped',
    'step.rejected': 'Rejected',
    'step.info_requested': 'Info Needed',
    'step.blocked': 'Blocked',
  },
  kn: {
    'nav.overview': 'ವಿವರಣೆ',
    'nav.new_request': 'ಹೊಸ ವಿನಂತಿ',
    'nav.workflows': 'ವರ್ಕ್ಫ್ಲೋಗಳು',
    'nav.audit_logs': 'ಆಡಿಟ್ ದಾಖಲೆ',
    'nav.policies': 'ನೀತಿಗಳು ಮತ್ತು ತಂಡ',
    'nav.insights': 'ಅಂತर्दೃಷ್ಟಿ',
    'role.active': 'ಸಕ್ರಿಯ ಪಾತ್ರ',
    'role.admin': 'ಎಲ್ಲ ವಿನಂತಿಗಳು ಮತ್ತು ನಿಯಮಗಳಿಗೆ ಪೂರ್ಣ ದೃশ্যತೆ.',
    'role.requestor': 'ನೀವು ಸಲ್ಲಿಸಿದ ವಿನಂತಿಗಳಿಗೆ ಸೀಮಿತ.',
    'role.approver': 'ನಿಮ್ಮ հերթೆಗೆ ಕಳುಹಿಸಲಾದ ವಿನಂತಿಗಳಿಗೆ ಸೀಮಿತ.',
    'role.reset': 'ಡೆಮೊ ಡೇಟಾ ಮರುಹೊಂದಿಸಿ',
    'role.resetting': 'ಮರುಹೊಂದಿಸಲಾಗುತ್ತಿದೆ...',
    'field.raw_request': 'ಸಹಜ ಭಾಷೆಯ ವಿನಂತಿ ಪಠ್ಯ',
    'field.raw_placeholder': 'ನಿಮ್ಮ ಅಗತ್ಯ, विभाग, ವೆಚ್ಚ, विक्रेता ಮತ್ತು ಗಡುವಿನ ಬಗ್ಗೆ ಇಮೇಲ್ ವಿನಂತಿಯನ್ನು ಅಂಟಿಸಿ...',
    'field.analyze_ai': 'AI ನೊಂದಿಗೆ ವಿಶ್ಲೇಷಿಸಿ',
    'field.parse_rules': 'ನಿಯಮಗಳೊಂದಿಗೆ ವಿಶ್ಲೇಷಿಸಿ',
    'field.extracted': 'ಹೊರತೆಗೆಯಲಾದ ವಿವರಗಳು',
    'field.title': 'ವಿನಂತಿ ಶೀರ್ಷಿಕೆ',
    'field.department': 'ವಿಭಾಗ',
    'field.cost_center': 'ವೆಚ್ಚ ಕೇಂದ್ರ',
    'field.estimated_cost': 'ಅಂದಾಜು ವೆಚ್ಚ (INR)',
    'field.quantity': 'ಪ್ರಮಾಣ',
    'field.vendor': 'ವिक्रेता ಹೆಸರು',
    'field.needed_by': 'ಅಗತ್ಯ ದಿನಾಂಕ',
    'field.category': 'ವರ್ಗ',
    'field.priority': 'ಪ್ರಾಧಾನ್ಯತೆ',
    'field.urgency': 'ತುರ್ತು justification',
    'field.justification': 'ವ್ಯವಹಾರ justification',
    'field.sensitive': 'ಸೂಕ್ಷ್ಮ ಡೇಟಾ, ಉತ್ಪಾದನಾ credentials ಅಥವಾ ಬಾಹ್ಯ ಭದ್ರತಾ audit (POL-SEC-05)',
    'field.submit': 'ವರ್ಕ್ಫ್ಲೋ ಸಲ್ಲಿಸಿ',
    'field.submitting': 'ಸಲ್ಲಿಸಲಾಗುತ್ತಿದೆ...',
    'field.complete': 'POL-CMP-01 ಸೂಚಿಸಿದ ಅಗತ್ಯ ಕ್ಷೇತ್ರಗಳನ್ನು ಪೂರ್ಣಗೊಳಿಸಿ.',
    'field.analyzing': 'ವಿಶ್ಲೇಷಿಸಲಾಗುತ್ತಿದೆ...',
    'field.placeholder_department': 'ಉದಾ. HR & People',
    'field.placeholder_cost_center': 'ಉದಾ. CC-HR-2026-Q1',
    'field.placeholder_cost': 'ಉದಾ. 195000',
    'field.placeholder_quantity': 'ಉದಾ. 10',
    'field.placeholder_vendor': 'ಉದಾ. WorkNest Interiors',
    'field.placeholder_urgency': 'ವಿಳಂಬವಾದರೆ ಕಾರ್ಯಾಚರಣೆಯ ಪರಿಣಾಮವನ್ನು ವಿವರಿಸಿ',
    'field.placeholder_justification': 'ಈ ವೆಚ್ಚ ಅಥವಾ ಸಾಮರ್ಥ್ಯ ವಿನಂತಿಯ ಸಂಕ್ಷಿಪ್ತ ಕಾರಣ...',
    'error.complete': 'POL-CMP-01 ಸೂಚಿಸಿದ ಅಗತ್ಯ ಕ್ಷೇತ್ರಗಳನ್ನು ಪೂರ್ಣಗೊಳಿಸಿ.',
    'error.network': 'ವರ್ಕ್ಫ್ಲೋ ಸಲ್ಲಿಸುವಾಗ ನೆಟ್‌ವರ್ಕ್ ದೋಷ.',
    'status.approved': 'ಅನುಮೋದಿಸಲಾಗಿದೆ',
    'status.in_review': 'ಪರಿಶೀಲನೆಯಲ್ಲಿದೆ',
    'status.info_needed': 'ಮಾಹಿತಿ ಬೇಕು',
    'status.blocked_policy': 'ನೀತಿ ನಿರ್ಬಂಧಿಸಲಾಗಿದೆ',
    'status.rejected': 'ತಿರಸ್ಕೃತ',
    'status.draft_incomplete': 'ಅಸಂಪೂರ್ಣ ಕರಡು',
    'step.pending': 'ಬಾಕಿ',
    'step.waiting_human': 'ಕಾಯುತ್ತಿದೆ',
    'step.completed': 'ಪೂರ್ಣಗೊಂಡಿದೆ',
    'step.escalated_backup': 'ಬ್ಯಾಕಪ್‌ಗೆ ವರ್ಗಾಯಿಸಲಾಗಿದೆ',
    'step.skipped_fasttrack': 'ಬಿಟ್ಟುಹೋಯಿತು',
    'step.rejected': 'ತಿರಸ್ಕೃತ',
    'step.info_requested': 'ಮಾಹಿತಿ ಬೇಕು',
    'step.blocked': 'ನಿರ್ಬಂಧಿಸಲಾಗಿದೆ',
  },
  hi: {
    'nav.overview': 'सारांश',
    'nav.new_request': 'नई अनुरोध',
    'nav.workflows': 'वर्कफ़्लो',
    'nav.audit_logs': 'ऑडिट लॉग',
    'nav.policies': 'नीतियाँ और टीम',
    'nav.insights': 'इनसाइट्स',
    'role.active': 'सक्रिय भूमिका',
    'role.admin': 'सभी अनुरोधों और नियमों की पूर्ण दृश्यता।',
    'role.requestor': 'केवल आपके द्वारा भेजे गए अनुरोध।',
    'role.approver': 'आपकी कतार में भेजे गए अनुरोध।',
    'role.reset': 'डेमो डेटा रीसेट करें',
    'role.resetting': 'रीसेट हो रहा है...',
    'field.raw_request': 'प्राकृतिक भाषा अनुरोध पाठ',
    'field.raw_placeholder': 'आवश्यकता, विभाग, लागत, विक्रेता और लक्ष्य तिथि बताने वाला ईमेल अनुरोध पेस्ट करें...',
    'field.analyze_ai': 'AI से विश्लेषण',
    'field.parse_rules': 'नियमों से विश्लेषण',
    'field.extracted': 'निकाले गए विवरण',
    'field.title': 'अनुरोध शीर्षक',
    'field.department': 'विभाग',
    'field.cost_center': 'कॉस्ट सेंटर',
    'field.estimated_cost': 'अनुमानित लागत (INR)',
    'field.quantity': 'मात्रा',
    'field.vendor': 'विक्रेता नाम',
    'field.needed_by': 'आवश्यक तिथि',
    'field.category': 'श्रेणी',
    'field.priority': 'प्राथमिकता',
    'field.urgency': 'तत्कालता का कारण',
    'field.justification': 'व्यावसायिक justification',
    'field.sensitive': 'संवेदनशील डेटा, उत्पादन credentials या बाहरी सुरक्षा audit (POL-SEC-05)',
    'field.submit': 'वर्कफ़्लो भेजें',
    'field.submitting': 'भेजा जा रहा है...',
    'field.complete': 'POL-CMP-01 द्वारा चिन्हित आवश्यक फ़ील्ड पूरे करें।',
    'field.analyzing': 'विश्लेषण हो रहा है...',
    'field.placeholder_department': 'उदा. HR & People',
    'field.placeholder_cost_center': 'उदा. CC-HR-2026-Q1',
    'field.placeholder_cost': 'उदा. 195000',
    'field.placeholder_quantity': 'उदा. 10',
    'field.placeholder_vendor': 'उदा. WorkNest Interiors',
    'field.placeholder_urgency': 'विलंब होने पर संचालन पर प्रभाव बताएं',
    'field.placeholder_justification': 'इस खर्च या क्षमता अनुरोध का संक्षिप्त कारण...',
    'error.complete': 'POL-CMP-01 द्वारा चिन्हित आवश्यक फ़ील्ड पूरे करें।',
    'error.network': 'वर्कफ़्लो भेजते समय नेटवर्क त्रुटि।',
    'status.approved': 'अनुमोदित',
    'status.in_review': 'समीक्षा में',
    'status.info_needed': 'जानकारी चाहिए',
    'status.blocked_policy': 'नीति से अवरुद्ध',
    'status.rejected': 'अस्वीकृत',
    'status.draft_incomplete': 'अपूर्ण ड्राफ्ट',
    'step.pending': 'लंबित',
    'step.waiting_human': 'प्रतीक्षा',
    'step.completed': 'पूर्ण',
    'step.escalated_backup': 'बैकअप को भेजा गया',
    'step.skipped_fasttrack': 'छोड़ा गया',
    'step.rejected': 'अस्वीकृत',
    'step.info_requested': 'जानकारी चाहिए',
    'step.blocked': 'अवरुद्ध',
  },
};

interface I18nContextValue {
  language: Language;
  setLanguage: (language: Language) => void;
  t: (key: TranslationKey) => string;
  workflowStatus: (status: WorkflowStatus) => string;
  stepStatus: (status: StepStatus) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() => {
    const saved = window.localStorage.getItem('flowledger-language');
    return saved === 'kn' || saved === 'hi' ? saved : 'en';
  });

  useEffect(() => {
    window.localStorage.setItem('flowledger-language', language);
    document.documentElement.lang = language === 'kn' ? 'kn' : language === 'hi' ? 'hi' : 'en';
  }, [language]);

  const value = useMemo<I18nContextValue>(() => ({
    language,
    setLanguage: setLanguageState,
    t: (key) => translations[language][key],
    workflowStatus: (status) => translations[language][`status.${status}` as TranslationKey],
    stepStatus: (status) => translations[language][`step.${status}` as TranslationKey],
  }), [language]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const context = useContext(I18nContext);
  if (!context) throw new Error('useI18n must be used within LanguageProvider');
  return context;
}
