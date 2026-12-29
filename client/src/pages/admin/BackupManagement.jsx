import React, { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Table,
  Button,
  Typography,
  Space,
  Popconfirm,
  Tag,
  Tooltip,
} from "antd";
import {
  Download,
  Trash2,
  HardDrive,
  Cloud,
  CheckCircle,
  ArrowLeft,
  ChevronRight,
  Database,
  Settings,
} from "lucide-react";
import { toast } from "react-toastify";
import { api } from "../../api/client.js";

const { Title, Text } = Typography;

export default function BackupManagement() {
  const navigate = useNavigate();
  const [backups, setBackups] = useState([]);
  const [loading, setLoading] = useState(false);
  const [triggeringLocal, setTriggeringLocal] = useState(false);
  const [triggeringCloud, setTriggeringCloud] = useState(false);

  const fetchBackups = async () => {
    try {
      setLoading(true);
      const res = await api.get("/backups");
      setBackups(res.data?.backups || []);
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to fetch backups");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBackups();
  }, []);

  const triggerBackup = async (localOnly = false, cloudOnly = false) => {
    try {
      if (localOnly) setTriggeringLocal(true);
      else if (cloudOnly) setTriggeringCloud(true);

      toast.info(
        `Triggering ${localOnly ? "local" : "cloud"} backup... This may take a few minutes.`,
      );
      const res = await api.post(
        "/backups/trigger",
        { localOnly, cloudOnly },
        { timeout: 10 * 60 * 1000 },
      );
      const warnings = res?.data?.warnings || [];
      const providers = res?.data?.providers || [];
      if (warnings.length > 0) {
        toast.warning(
          `Backup completed (${providers.join(", ") || "Local"}), with warnings: ${warnings.join(" | ")}`,
        );
      } else {
        toast.success(
          providers.length > 0
            ? `Backup completed successfully (${providers.join(", ")})!`
            : "Backup completed successfully!",
        );
      }
      fetchBackups();
    } catch (err) {
      toast.error(err?.response?.data?.details || err?.response?.data?.error || err?.message || "Failed to trigger backup");
    } finally {
      if (localOnly) setTriggeringLocal(false);
      else if (cloudOnly) setTriggeringCloud(false);
    }
  };

  const deleteBackup = async (filename) => {
    try {
      await api.delete(`/backups/${encodeURIComponent(filename)}`);
      toast.success(`Deleted ${filename}`);
      fetchBackups();
    } catch (err) {
      toast.error(err?.response?.data?.error || err?.message || "Failed to delete backup");
    }
  };

  const apiBase = String(api.defaults.baseURL || "/api").replace(/\/$/, "");

  const columns = [
    {
      title: "Filename",
      dataIndex: "filename",
      key: "filename",
      render: (text) => <Text strong>{text}</Text>,
    },
    {
      title: "Type",
      dataIndex: "type",
      key: "type",
      render: (type) => (
        <Tag color={type === "Database" ? "blue" : "purple"}>{type}</Tag>
      ),
    },
    {
      title: "Size",
      dataIndex: "size",
      key: "size",
      render: (size) => {
        const mb = (size / (1024 * 1024)).toFixed(2);
        return `${mb} MB`;
      },
    },
    {
      title: "Created At",
      dataIndex: "createdAt",
      key: "createdAt",
      render: (date) => new Date(date).toLocaleString(),
    },
    {
      title: "Actions",
      key: "actions",
      render: (_, record) => (
        <Space size="middle">
          <Tooltip title="Download">
            <Button
              type="primary"
              icon={<Download size={16} />}
              href={`${apiBase}/backups/download/${encodeURIComponent(record.filename)}`}
              target="_blank"
            />
          </Tooltip>
          <Tooltip title="Delete">
            <Popconfirm
              title="Delete this backup?"
              description="Are you sure you want to permanently delete this backup?"
              onConfirm={() => deleteBackup(record.filename)}
              okText="Yes"
              cancelText="No"
            >
              <Button type="primary" danger icon={<Trash2 size={16} />} />
            </Popconfirm>
          </Tooltip>
        </Space>
      ),
    },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-4 pb-8">
      <nav
        aria-label="Breadcrumb"
        className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 font-medium pt-1"
      >
        <Link
          to="/system-configuration"
          className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
        >
          System Configuration
        </Link>
        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
        <span className="text-slate-800 dark:text-slate-200 font-semibold">
          Backup Management
        </span>
      </nav>

      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 bg-white dark:bg-slate-900 px-4 py-3.5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-brand-50 dark:bg-brand-950/70 border border-brand-100 dark:border-brand-900 text-brand-900 dark:text-brand-300 flex items-center justify-center shrink-0">
            <Database className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              System Backups
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Trigger manual backups and manage local and cloud archives
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => navigate("/system-configuration")}
            className="btn-secondary h-9 px-3.5 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <ArrowLeft size={15} />
            <span>Back</span>
          </button>
          <button
            type="button"
            onClick={() => navigate("/system-configuration/backups")}
            className="btn-secondary h-9 px-3.5 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Settings size={15} />
            <span>Cloud Settings</span>
          </button>
          <button
            type="button"
            onClick={() => triggerBackup(true, false)}
            disabled={triggeringLocal || triggeringCloud}
            className="btn-secondary h-9 px-3.5 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <HardDrive size={15} />
            <span>{triggeringLocal ? "Backing up..." : "Backup Locally"}</span>
          </button>
          <button
            type="button"
            onClick={() => triggerBackup(false, true)}
            disabled={triggeringCloud || triggeringLocal}
            className="btn-primary h-9 px-4 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Cloud size={15} />
            <span>{triggeringCloud ? "Uploading..." : "Back up to Cloud"}</span>
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden p-4">
        <Table
          columns={columns}
          dataSource={backups}
          rowKey="filename"
          loading={loading}
          pagination={{ pageSize: 10 }}
        />
      </div>

      <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 p-4 flex items-start gap-3">
        <CheckCircle className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
        <div>
          <h3 className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">
            Automated Backups are Active
          </h3>
          <p className="text-xs text-emerald-800/80 dark:text-emerald-300/80 mt-0.5 leading-relaxed">
            Database backups run automatically every night at 12:00 AM and are
            pushed to the configured cloud storage. Manual backups act as a
            fallback and will also immediately push data to the cloud and send
            email notifications.
          </p>
        </div>
      </div>
    </div>
  );
}
