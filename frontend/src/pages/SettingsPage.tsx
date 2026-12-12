import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Copy, Globe, Key, Plus, Terminal, Trash2 } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { FormField, Input } from "@/components/ui/FormPrimitives";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { apiRequest } from "@/services/api";
import { formatDate } from "@/lib/utils";
import type { McpToken, Workspace } from "@/types";

export function SettingsPage() {
  const { workspace, refreshMe } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [wsName, setWsName] = useState(workspace?.name || "");
  const [wsWebsite, setWsWebsite] = useState(workspace?.website || "");
  const [tokenName, setTokenName] = useState("Claude Desktop / Web MCP");
  const [createdToken, setCreatedToken] = useState<McpToken | null>(null);

  const { data: tokens = [] } = useQuery<McpToken[]>({
    queryKey: ["mcp-tokens"],
    queryFn: () => apiRequest<McpToken[]>("/api/auth/mcp-tokens"),
  });

  const updateWsMut = useMutation({
    mutationFn: () =>
      apiRequest<Workspace>("/api/auth/workspace", {
        method: "PATCH",
        body: JSON.stringify({ name: wsName.trim(), website: wsWebsite.trim() || null }),
      }),
    onSuccess: async () => {
      await refreshMe();
      toast("Workspace settings saved", "success");
    },
    onError: (err: any) => toast(err?.message || "Update failed", "error"),
  });

  const createTokenMut = useMutation({
    mutationFn: () =>
      apiRequest<McpToken>("/api/auth/mcp-tokens", {
        method: "POST",
        body: JSON.stringify({ name: tokenName.trim() || "Claude MCP Connection" }),
      }),
    onSuccess: (tok) => {
      setCreatedToken(tok);
      queryClient.invalidateQueries({ queryKey: ["mcp-tokens"] });
      toast("MCP token generated! Copy it now — it will not be shown again.", "success");
    },
    onError: (err: any) => toast(err?.message || "Failed to generate token", "error"),
  });

  const revokeTokenMut = useMutation({
    mutationFn: (id: string) => apiRequest(`/api/auth/mcp-tokens/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mcp-tokens"] });
      toast("MCP token revoked", "info");
    },
  });

  const mcpEndpoint = `${window.location.origin}/mcp`;

  return (
    <AppLayout
      title="Settings"
      subtitle="Manage workspace settings and connect your Claude account via remote MCP."
      breadcrumb="Manage / Settings"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Claude MCP Integration Card */}
        <div className="lg:col-span-7 cf-card p-6 space-y-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#EEF0FF] dark:bg-[#635BFF]/15 text-[#635BFF]">
              <Terminal className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold">Claude Remote MCP Integration</h2>
              <p className="text-xs text-[#737789]">
                Connect Claude to your workspace using Streamable HTTP transport and a revocable Bearer token.
              </p>
            </div>
          </div>

          <div className="rounded-[10px] border border-[#E8EAF0] dark:border-slate-800 bg-[#F8F9FC] dark:bg-[#0F121D] p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#737789]">MCP Server URL</span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(mcpEndpoint);
                  toast("MCP URL copied", "success");
                }}
                className="text-[#635BFF] inline-flex items-center gap-1 font-medium hover:underline"
              >
                <Copy className="h-3.5 w-3.5" /> Copy URL
              </button>
            </div>
            <code className="block text-sm font-mono text-[#171923] dark:text-slate-100 break-all">{mcpEndpoint}</code>
            <p className="text-[#737789] pt-1">
              Transport: <strong>Streamable HTTP</strong> · Auth: <strong>Authorization: Bearer &lt;token&gt;</strong> ·
              12 tools available
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              createTokenMut.mutate();
            }}
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <Input
              type="text"
              leftIcon={<Key className="h-4 w-4" />}
              value={tokenName}
              onChange={(e) => setTokenName(e.target.value)}
              placeholder="Token label (e.g., Claude Desktop)"
              wrapperClassName="flex-1"
            />
            <button type="submit" disabled={createTokenMut.isPending} className="cf-btn-primary h-11 shrink-0">
              <Plus className="h-4 w-4" /> Generate Token
            </button>
          </form>

          {createdToken?.token && (
            <div className="rounded-[10px] border border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/30 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                  New MCP Token (copy now — shown once)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(createdToken.token!);
                    toast("Token copied to clipboard", "success");
                  }}
                  className="text-xs font-semibold text-emerald-700 hover:underline inline-flex items-center gap-1"
                >
                  <Copy className="h-3.5 w-3.5" /> Copy Token
                </button>
              </div>
              <code className="block text-xs font-mono break-all text-emerald-900 dark:text-emerald-200">
                {createdToken.token}
              </code>
            </div>
          )}

          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#737789]">Active MCP Tokens</h3>
            {!tokens.length ? (
              <p className="text-xs text-[#737789]">No active tokens yet. Generate one above to connect Claude.</p>
            ) : (
              <div className="divide-y divide-[#E8EAF0] dark:divide-slate-800 border border-[#E8EAF0] dark:border-slate-800 rounded-[10px]">
                {tokens.map((t) => (
                  <div key={t.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Key className="h-4 w-4 text-[#737789] shrink-0" />
                      <div className="min-w-0">
                        <p className="font-medium text-[#171923] dark:text-white truncate">{t.name}</p>
                        <p className="text-[#737789]">
                          <code>{t.token_prefix}</code> · Created {formatDate(t.created_at)}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => revokeTokenMut.mutate(t.id)}
                      className="text-rose-600 hover:text-rose-700 p-1"
                      title="Revoke token"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Workspace Settings */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateWsMut.mutate();
          }}
          className="lg:col-span-5 cf-card p-6 space-y-4 h-fit"
        >
          <h2 className="text-base font-semibold">Workspace Profile</h2>
          <FormField label="Workspace Name">
            <Input
              type="text"
              required
              leftIcon={<Building2 className="h-4 w-4" />}
              value={wsName}
              onChange={(e) => setWsName(e.target.value)}
            />
          </FormField>
          <FormField label="Website">
            <Input
              type="url"
              leftIcon={<Globe className="h-4 w-4" />}
              value={wsWebsite}
              onChange={(e) => setWsWebsite(e.target.value)}
              placeholder="https://studio.com"
            />
          </FormField>
          <button type="submit" disabled={updateWsMut.isPending} className="cf-btn-primary h-11">
            {updateWsMut.isPending ? "Saving..." : "Save Workspace"}
          </button>
        </form>
      </div>
    </AppLayout>
  );
}
