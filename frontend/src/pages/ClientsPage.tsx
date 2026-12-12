import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, Users } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { EmptyState } from "@/components/common/EmptyState";
import { Modal } from "@/components/common/Modal";
import { FormField, Input, SearchInput, Textarea } from "@/components/ui/FormPrimitives";
import { useToast } from "@/contexts/ToastContext";
import { apiRequest } from "@/services/api";
import type { Client } from "@/types";

export function ClientsPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [contactInfo, setContactInfo] = useState("");
  const [notes, setNotes] = useState("");

  const { data: clients = [], isLoading } = useQuery<Client[]>({
    queryKey: ["clients", search],
    queryFn: () => apiRequest<Client[]>(`/api/clients${search ? `?search=${encodeURIComponent(search)}` : ""}`),
  });

  const saveMut = useMutation({
    mutationFn: () => {
      const payload = {
        name: name.trim(),
        email: email.trim() || null,
        company: company.trim() || null,
        contact_info: contactInfo.trim() || null,
        notes: notes.trim() || null,
      };
      if (editing) {
        return apiRequest(`/api/clients/${editing.id}`, { method: "PATCH", body: JSON.stringify(payload) });
      }
      return apiRequest("/api/clients", { method: "POST", body: JSON.stringify(payload) });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["clients"] });
      toast(editing ? "Client updated" : "Client created", "success");
      closeModal();
    },
    onError: (err: any) => toast(err?.message || "Failed to save client", "error"),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiRequest(`/api/clients/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["clients"] });
      toast("Client deleted", "info");
    },
    onError: (err: any) => toast(err?.message || "Cannot delete client", "error"),
  });

  function openNew() {
    setEditing(null);
    setName("");
    setEmail("");
    setCompany("");
    setContactInfo("");
    setNotes("");
    setModalOpen(true);
  }

  function openEdit(c: Client) {
    setEditing(c);
    setName(c.name);
    setEmail(c.email || "");
    setCompany(c.company || "");
    setContactInfo(c.contact_info || "");
    setNotes(c.notes || "");
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    setEditing(null);
  }

  return (
    <AppLayout
      title="Clients"
      subtitle="Manage client contacts, companies, and associated projects."
      breadcrumb="Manage / Clients"
      primaryAction={
        <button type="button" onClick={openNew} className="cf-btn-primary h-9 py-0 px-3.5 text-xs sm:text-sm">
          <Plus className="h-4 w-4" /> Add Client
        </button>
      }
    >
      <div className="mb-6 w-full sm:w-72">
        <SearchInput
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onClear={() => setSearch("")}
          placeholder="Search clients..."
          className="h-10"
        />
      </div>

      {isLoading ? (
        <div className="cf-card p-8 text-center text-sm text-[#737789]">Loading clients...</div>
      ) : !clients.length ? (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title="No clients yet"
          description="Add your first client to link projects and share deliverables."
          action={
            <button type="button" onClick={openNew} className="cf-btn-primary">
              <Plus className="h-4 w-4" /> Add Client
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {clients.map((c) => (
            <div key={c.id} className="cf-card p-5 flex flex-col justify-between hover:border-[#635BFF]/40 transition">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EEF0FF] dark:bg-[#635BFF]/20 text-xs font-semibold text-[#635BFF]">
                      {c.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold truncate">{c.name}</h3>
                      {c.company && <p className="text-xs text-[#737789] truncate">{c.company}</p>}
                    </div>
                  </div>
                  <span className="rounded-full bg-[#EEF0FF] dark:bg-[#635BFF]/15 text-[#635BFF] px-2.5 py-0.5 text-xs font-medium shrink-0">
                    {c.project_count} {c.project_count === 1 ? "project" : "projects"}
                  </span>
                </div>
                <div className="mt-3.5 space-y-1 text-xs text-[#737789]">
                  {c.email && <p>{c.email}</p>}
                  {c.contact_info && <p>{c.contact_info}</p>}
                </div>
                {c.notes && (
                  <p className="mt-3 rounded-[10px] bg-[#F8F9FC] dark:bg-[#0F121D] p-2.5 text-xs text-[#737789] border border-[#E8EAF0] dark:border-slate-800">
                    Private note: {c.notes}
                  </p>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-[#E8EAF0] dark:border-slate-800 flex items-center justify-between text-xs">
                <button type="button" onClick={() => openEdit(c)} className="font-medium text-[#635BFF] hover:underline">
                  Edit details
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(`Delete client "${c.name}"?`)) deleteMut.mutate(c.id);
                  }}
                  className="text-[#737789] hover:text-rose-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={editing ? "Edit Client" : "Add Client"}
        description="Private client notes are never exposed in public client portals."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) saveMut.mutate();
          }}
          className="space-y-4"
        >
          <FormField label="Client Name *">
            <Input type="text" required value={name} onChange={(e) => setName(e.target.value)} />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Email">
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </FormField>
            <FormField label="Company">
              <Input type="text" value={company} onChange={(e) => setCompany(e.target.value)} />
            </FormField>
          </div>
          <FormField label="Contact Info">
            <Input type="text" value={contactInfo} onChange={(e) => setContactInfo(e.target.value)} />
          </FormField>
          <FormField label="Private Notes">
            <Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={closeModal} className="cf-btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saveMut.isPending} className="cf-btn-primary">
              {saveMut.isPending ? "Saving..." : "Save Client"}
            </button>
          </div>
        </form>
      </Modal>
    </AppLayout>
  );
}
