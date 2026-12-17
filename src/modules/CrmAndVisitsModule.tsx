import React, { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  MapPin,
  Camera,
  Mail,
  Download,
  Send,
  Plus,
  Trash2,
  ClipboardCheck,
} from 'lucide-react';
import {
  Branch,
  CrmLead,
  SiteVisit,
  StaffDirectoryEntry,
  UserAccount,
  VisitChecklistEntry,
} from '../types/hrms';
import { CameraCaptureModal } from '../components/CameraCaptureModal';
import {
  exportAllSiteVisitsPdf,
  exportCrmLeadsPdf,
  exportCsv,
  exportSiteVisitPdf,
  getCurrentGpsPosition,
} from '../utils/helpers';

interface CrmAndVisitsModuleProps {
  currentUser: UserAccount;
  branches: Branch[];
  staff: StaffDirectoryEntry[];
  leads: CrmLead[];
  siteVisits: SiteVisit[];
  visitChecklistItems: string[];
  onSaveVisitChecklist?: (items: string[]) => Promise<void>;
  onCreateLead: (
    data: Omit<CrmLead, 'id' | 'createdByUid' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onUpdateLeadStage: (
    leadId: string,
    stage: CrmLead['stage']
  ) => Promise<void>;
  onCreateSiteVisit: (
    data: Omit<SiteVisit, 'id' | 'agentUid' | 'agentName' | 'createdAt'>
  ) => Promise<void>;
  onMarkVisitReportSent: (visitId: string) => Promise<void>;
  companyName: string;
  companyEmail: string;
  companyPhone: string;
  initialSubTab?: 'visits' | 'crm';
}

export const CrmAndVisitsModule: React.FC<CrmAndVisitsModuleProps> = ({
  currentUser,
  branches,
  staff,
  leads,
  siteVisits,
  visitChecklistItems,
  onSaveVisitChecklist,
  onCreateLead,
  onUpdateLeadStage,
  onCreateSiteVisit,
  onMarkVisitReportSent,
  companyName,
  companyEmail,
  companyPhone,
  initialSubTab,
}) => {
  const isClient = currentUser.role === 'client';
  const canDownload =
    !isClient || currentUser.permissions.includes('view_and_download');
  const canManageChecklist =
    currentUser.role === 'admin' ||
    currentUser.role === 'hr' ||
    currentUser.role === 'branch_manager' ||
    currentUser.role === 'supervisor';

  const [subTab, setSubTab] = useState<'visits' | 'crm'>(
    initialSubTab || 'visits'
  );

  useEffect(() => {
    if (initialSubTab && !isClient) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab, isClient]);
  const [branchId, setBranchId] = useState(
    currentUser.primaryBranchId || branches[0]?.id || ''
  );

  // CRM Lead Form
  const [clientName, setClientName] = useState('');
  const [company, setCompany] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [estimatedValue, setEstimatedValue] = useState('120000');
  const [assignedToUid, setAssignedToUid] = useState(
    staff[0]?.uid || currentUser.uid
  );
  const [leadNotes, setLeadNotes] = useState('');

  // Site Visit Form & Checklist
  const [visitClientName, setVisitClientName] = useState('');
  const [visitClientEmail, setVisitClientEmail] = useState('');
  const [discussionPoints, setDiscussionPoints] = useState('');
  const [actionItems, setActionItems] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>({});
  const [newChecklistLabel, setNewChecklistLabel] = useState('');

  // Visit Report Filters
  const [visitBranchFilter, setVisitBranchFilter] = useState('all');
  const [visitFromDate, setVisitFromDate] = useState('');
  const [visitToDate, setVisitToDate] = useState('');

  // CRM Report Filters
  const [crmBranchFilter, setCrmBranchFilter] = useState('all');
  const [crmStageFilter, setCrmStageFilter] = useState<
    'all' | CrmLead['stage']
  >('all');

  useEffect(() => {
    setCheckedMap((prev) => {
      const next: Record<string, boolean> = {};
      visitChecklistItems.forEach((item) => {
        next[item] = Boolean(prev[item]);
      });
      return next;
    });
  }, [visitChecklistItems]);

  const branchMap = useMemo(
    () => new Map(branches.map((b) => [b.id, b.name])),
    [branches]
  );

  const filteredSiteVisits = useMemo(() => {
    return siteVisits.filter((v) => {
      if (visitBranchFilter !== 'all' && v.branchId !== visitBranchFilter) {
        return false;
      }
      if (visitFromDate && v.visitDate < visitFromDate) return false;
      if (visitToDate && v.visitDate > visitToDate) return false;
      return true;
    });
  }, [siteVisits, visitBranchFilter, visitFromDate, visitToDate]);

  const filteredLeads = useMemo(() => {
    return leads.filter((ld) => {
      if (crmBranchFilter !== 'all' && ld.branchId !== crmBranchFilter) {
        return false;
      }
      if (crmStageFilter !== 'all' && ld.stage !== crmStageFilter) return false;
      return true;
    });
  }, [leads, crmBranchFilter, crmStageFilter]);

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    const assignee =
      staff.find((s) => s.uid === assignedToUid) || {
        uid: currentUser.uid,
        name: currentUser.name,
      };
    if (!clientName.trim() || !company.trim() || !branchId) return;
    await onCreateLead({
      clientName: clientName.trim(),
      company: company.trim(),
      phone: phone.trim(),
      email: email.trim(),
      branchId,
      stage: 'new',
      assignedToUid: assignee.uid,
      assignedToName: assignee.name,
      estimatedValue: Number(estimatedValue) || 0,
      notes: leadNotes.trim(),
    });
    setClientName('');
    setCompany('');
    setPhone('');
    setEmail('');
    setLeadNotes('');
  };

  const handleLogVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visitClientName.trim() || !discussionPoints.trim() || !branchId) return;
    const gps = await getCurrentGpsPosition();
    const checklistItems: VisitChecklistEntry[] = visitChecklistItems.map(
      (label) => ({
        label,
        checked: Boolean(checkedMap[label]),
      })
    );
    await onCreateSiteVisit({
      branchId,
      clientName: visitClientName.trim(),
      clientEmail: visitClientEmail.trim(),
      lat: gps.lat,
      lng: gps.lng,
      photoUrl,
      discussionPoints: discussionPoints.trim(),
      actionItems: actionItems.trim(),
      checklistItems,
      reportSent: true,
      visitDate: new Date().toISOString().slice(0, 10),
    });
    setVisitClientName('');
    setVisitClientEmail('');
    setDiscussionPoints('');
    setActionItems('');
    setPhotoUrl('');
    setCheckedMap({});
  };

  const buildVisitMailto = (v: SiteVisit) => {
    const to = [v.clientEmail, companyEmail].filter(Boolean).join(',');
    const subject = `${companyName} — Site Visit Report: ${v.clientName} (${v.visitDate})`;
    const body = `Site Visit Summary\nClient: ${v.clientName}\nBranch: ${branchMap.get(v.branchId) || v.branchId}\nField Agent: ${v.agentName}\nGeo-Tag: ${v.lat || ''}, ${v.lng || ''}\n\nDiscussion Points:\n${v.discussionPoints}\n\nAction Items:\n${v.actionItems || 'None'}\n\nSent via ${companyName} (${companyEmail} | +91 ${companyPhone})`;
    return `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            CRM Pipeline & Field Site Visits
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Geo-tagged client visit logs with photo proof, automated management reports, direct client email dispatch, and lead tracking.
          </p>
        </div>

        {!isClient && (
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setSubTab('visits')}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                subTab === 'visits'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Site Visit Logs
            </button>
            <button
              type="button"
              onClick={() => setSubTab('crm')}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                subTab === 'crm'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              CRM Leads
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: SITE VISITS */}
      {subTab === 'visits' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {!isClient && (
            <form
              onSubmit={handleLogVisit}
              className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3.5"
            >
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Log Field Client Site Visit
                </h3>
              </div>

              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  value={visitClientName}
                  onChange={(e) => setVisitClientName(e.target.value)}
                  placeholder="Client / Site Name"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
                <input
                  type="email"
                  value={visitClientEmail}
                  onChange={(e) => setVisitClientEmail(e.target.value)}
                  placeholder="Client Email (for report)"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <textarea
                rows={3}
                required
                value={discussionPoints}
                onChange={(e) => setDiscussionPoints(e.target.value)}
                placeholder="Discussion Points (guard deployment, perimeter lighting, SLA review...)"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />

              <textarea
                rows={2}
                value={actionItems}
                onChange={(e) => setActionItems(e.target.value)}
                placeholder="Action Items & Next Steps..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />

              {/* Customizable Site Visit Checklist */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                    <ClipboardCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>
                      Visit Checklist ({visitChecklistItems.filter((i) => checkedMap[i]).length}/{visitChecklistItems.length})
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5 max-h-44 overflow-y-auto">
                  {visitChecklistItems.map((item) => (
                    <div
                      key={item}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <label className="flex items-center gap-2 min-w-0 cursor-pointer flex-1">
                        <input
                          type="checkbox"
                          checked={Boolean(checkedMap[item])}
                          onChange={(e) =>
                            setCheckedMap((prev) => ({
                              ...prev,
                              [item]: e.target.checked,
                            }))
                          }
                          className="rounded border-slate-300 text-blue-600 shrink-0"
                        />
                        <span className="text-slate-700 dark:text-slate-200 truncate">
                          {item}
                        </span>
                      </label>
                      {canManageChecklist && onSaveVisitChecklist && (
                        <button
                          type="button"
                          aria-label={`Remove checklist item ${item}`}
                          onClick={() =>
                            onSaveVisitChecklist(
                              visitChecklistItems.filter((x) => x !== item)
                            )
                          }
                          className="p-0.5 text-slate-400 hover:text-red-500 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                  {visitChecklistItems.length === 0 && (
                    <p className="text-[11px] text-slate-500">
                      No checklist items configured. Add items below.
                    </p>
                  )}
                </div>

                {canManageChecklist && onSaveVisitChecklist && (
                  <div className="flex gap-1.5 pt-1">
                    <input
                      type="text"
                      value={newChecklistLabel}
                      onChange={(e) => setNewChecklistLabel(e.target.value)}
                      placeholder="Add new visit checklist item..."
                      className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const clean = newChecklistLabel.trim();
                        if (
                          !clean ||
                          visitChecklistItems.includes(clean) ||
                          visitChecklistItems.length >= 40
                        ) {
                          return;
                        }
                        await onSaveVisitChecklist([
                          ...visitChecklistItems,
                          clean.slice(0, 120),
                        ]);
                        setNewChecklistLabel('');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setShowPhotoModal(true)}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Camera className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  {photoUrl ? 'Retake Site Photo' : 'Capture Photo Proof'}
                </button>
                {photoUrl && (
                  <img
                    src={photoUrl}
                    alt="Site Proof"
                    className="w-12 h-9 rounded object-cover border border-slate-300"
                  />
                )}
              </div>

              <button
                type="submit"
                className="w-full rounded-lg bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 transition-colors"
              >
                Save Geo-Tagged Visit & Notify Management
              </button>
            </form>
          )}

          <div
            className={`${
              isClient ? 'lg:col-span-12' : 'lg:col-span-7'
            } rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Recorded Site Visits &amp; Reports ({filteredSiteVisits.length})
              </h3>
              {canDownload && filteredSiteVisits.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      exportCsv(
                        'securise-site-visits.csv',
                        [
                          'Date',
                          'Client',
                          'Branch',
                          'Agent',
                          'GPS',
                          'Discussion',
                          'Action Items',
                          'Checklist Verification',
                        ],
                        filteredSiteVisits.map((v) => [
                          v.visitDate,
                          v.clientName,
                          branchMap.get(v.branchId) || v.branchId,
                          v.agentName,
                          `${v.lat ?? ''}, ${v.lng ?? ''}`,
                          v.discussionPoints,
                          v.actionItems || '',
                          (v.checklistItems || [])
                            .map((c) => `${c.label}: ${c.checked ? 'Yes' : 'No'}`)
                            .join('; '),
                        ])
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      exportAllSiteVisitsPdf(
                        filteredSiteVisits,
                        branches,
                        `${visitBranchFilter === 'all' ? 'All Branches' : branchMap.get(visitBranchFilter) || visitBranchFilter}${visitFromDate || visitToDate ? ` · ${visitFromDate || '...'} to ${visitToDate || '...'}` : ''}`,
                        companyName,
                        companyEmail,
                        companyPhone
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Visit Report PDF
                  </button>
                </div>
              )}
            </div>

            <div className="grid sm:grid-cols-3 gap-2.5 pb-3 border-b border-slate-100 dark:border-slate-800">
              <select
                value={visitBranchFilter}
                onChange={(e) => setVisitBranchFilter(e.target.value)}
                aria-label="Filter visits by branch"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
              >
                <option value="all">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={visitFromDate}
                onChange={(e) => setVisitFromDate(e.target.value)}
                aria-label="Visit report from date"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="date"
                value={visitToDate}
                onChange={(e) => setVisitToDate(e.target.value)}
                aria-label="Visit report to date"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredSiteVisits.map((v) => (
                <div key={v.id} className="py-4 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                      {v.photoUrl && (
                        <img
                          src={v.photoUrl}
                          alt={v.clientName}
                          className="w-16 h-12 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                          referrerPolicy="no-referrer"
                        />
                      )}
                      <div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {v.visitDate} · {branchMap.get(v.branchId) || v.branchId} · Agent: {v.agentName}
                        </div>
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                          {v.clientName}
                        </h4>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                          {v.discussionPoints}
                        </p>
                        {v.actionItems && (
                          <p className="text-xs text-blue-700 dark:text-blue-400 mt-0.5">
                            Actions: {v.actionItems}
                          </p>
                        )}
                        {v.checklistItems && v.checklistItems.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {v.checklistItems.map((c) => (
                              <span
                                key={c.label}
                                className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                  c.checked
                                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {c.checked ? '✓' : '○'} {c.label}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {canDownload && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            exportSiteVisitPdf(
                              v,
                              branchMap.get(v.branchId) || v.branchId,
                              companyName,
                              companyEmail,
                              companyPhone
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Visit PDF
                        </button>
                        {!isClient && (
                          <a
                            href={buildVisitMailto(v)}
                            onClick={() => onMarkVisitReportSent(v.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:hover:bg-blue-700"
                          >
                            <Mail className="w-3.5 h-3.5" />
                            Email Client & HQ
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {filteredSiteVisits.length === 0 && (
                <p className="py-10 text-center text-xs text-slate-500">
                  {siteVisits.length === 0
                    ? 'No site visit reports logged yet.'
                    : 'No site visits match selected filters.'}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CRM PIPELINE */}
      {subTab === 'crm' && !isClient && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleCreateLead}
            className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3.5"
          >
            <div className="flex items-center gap-2">
              <Plus className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Add Client Lead
              </h3>
            </div>
            <input
              type="text"
              required
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="Decision Maker Name"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
            <input
              type="text"
              required
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="Client Organization"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Phone"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={assignedToUid}
                onChange={(e) => setAssignedToUid(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
              >
                {staff.map((s) => (
                  <option key={s.uid} value={s.uid}>
                    Assign: {s.name}
                  </option>
                ))}
              </select>
              <input
                type="number"
                value={estimatedValue}
                onChange={(e) => setEstimatedValue(e.target.value)}
                placeholder="Contract Value"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs tabular-nums text-slate-900 dark:text-white"
              />
            </div>
            <textarea
              rows={2}
              value={leadNotes}
              onChange={(e) => setLeadNotes(e.target.value)}
              placeholder="Requirement summary (guards, night patrol, CCTV)..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 dark:bg-blue-600 py-2.5 text-xs font-semibold text-white"
            >
              <Send className="w-3.5 h-3.5" />
              Create Lead & Push Notify Assignee
            </button>
          </form>

          <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Active Sales &amp; Client Pipeline ({filteredLeads.length})
                </h3>
              </div>
              {canDownload && filteredLeads.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      exportCsv(
                        `securise-crm-leads-${Date.now()}.csv`,
                        [
                          'Organization',
                          'Decision Maker',
                          'Branch',
                          'Phone',
                          'Email',
                          'Stage',
                          'Assignee',
                          'Estimated Value (INR)',
                          'Notes',
                        ],
                        filteredLeads.map((ld) => [
                          ld.company,
                          ld.clientName,
                          branchMap.get(ld.branchId) || ld.branchId,
                          ld.phone || '',
                          ld.email || '',
                          ld.stage,
                          ld.assignedToName,
                          ld.estimatedValue || 0,
                          ld.notes || '',
                        ])
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      exportCrmLeadsPdf(
                        filteredLeads,
                        branches,
                        `${crmBranchFilter === 'all' ? 'All Branches' : branchMap.get(crmBranchFilter) || crmBranchFilter} · Stage: ${crmStageFilter.replace('_', ' ').toUpperCase()}`,
                        companyName,
                        companyEmail,
                        companyPhone
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <Download className="w-3.5 h-3.5" />
                    CRM Report PDF
                  </button>
                </div>
              )}
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5 pb-3 border-b border-slate-100 dark:border-slate-800">
              <select
                value={crmBranchFilter}
                onChange={(e) => setCrmBranchFilter(e.target.value)}
                aria-label="Filter CRM leads by branch"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
              >
                <option value="all">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <select
                value={crmStageFilter}
                onChange={(e) =>
                  setCrmStageFilter(e.target.value as 'all' | CrmLead['stage'])
                }
                aria-label="Filter CRM leads by stage"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
              >
                <option value="all">All Pipeline Stages</option>
                <option value="new">New Lead</option>
                <option value="contacted">Contacted</option>
                <option value="site_survey">Site Survey</option>
                <option value="proposal">Proposal Sent</option>
                <option value="won">Won / Active Client</option>
                <option value="lost">Lost</option>
              </select>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredLeads.map((ld) => (
                <div
                  key={ld.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {ld.company} · {ld.clientName}
                    </div>
                    <div className="text-slate-500 tabular-nums">
                      Assignee: {ld.assignedToName} · Est. INR{' '}
                      {(ld.estimatedValue || 0).toLocaleString('en-IN')} ·{' '}
                      {ld.phone || ld.email || 'No contact'}
                    </div>
                  </div>
                  <select
                    value={ld.stage}
                    onChange={(e) =>
                      onUpdateLeadStage(ld.id, e.target.value as CrmLead['stage'])
                    }
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="new">New Lead</option>
                    <option value="contacted">Contacted</option>
                    <option value="site_survey">Site Survey</option>
                    <option value="proposal">Proposal Sent</option>
                    <option value="won">Won / Active Client</option>
                    <option value="lost">Lost</option>
                  </select>
                </div>
              ))}
              {filteredLeads.length === 0 && (
                <p className="py-10 text-center text-xs text-slate-500">
                  {leads.length === 0
                    ? 'No CRM leads added yet.'
                    : 'No CRM leads match selected filters.'}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {showPhotoModal && (
        <CameraCaptureModal
          mode="photo"
          title="Capture Site Visit Photo Proof"
          onClose={() => setShowPhotoModal(false)}
          onCapture={(res) => {
            if (res.imageUrl) setPhotoUrl(res.imageUrl);
            setShowPhotoModal(false);
          }}
        />
      )}
    </div>
  );
};
