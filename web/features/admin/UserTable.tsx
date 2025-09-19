"use client";

// Простая таблица пользователей для админки (RU-строки)

import { useCallback, useEffect, useMemo, useState } from "react";
import { apiClient } from "../../lib/apiClient";

type UserItem = {
  id: string;
  username: string;
  fullName: string;
  iin: string;
  email: string | null;
  phone: string | null;
  role: "EMPLOYEE" | "SUPERVISOR" | "ADMIN";
  langPref: "RU" | "KZ";
  departmentId: string | null;
  lockedUntil: string | null;
};

type UsersResponse = {
  items: UserItem[];
  total: number;
  page: number;
  pageSize: number;
};

type Department = { id: string; nameRu: string; nameKz: string };

const container = {
  display: "flex",
  flexDirection: "column",
  gap: "1rem",
} as const;

const controls = {
  display: "flex",
  gap: "0.5rem",
  alignItems: "center",
} as const;

const tableStyle = {
  width: "100%",
  borderCollapse: "separate" as const,
  borderSpacing: "0 8px",
};

const thTd = {
  textAlign: "left" as const,
  padding: "10px 12px",
  background: "#fff",
};

const button = {
  padding: "8px 12px",
  borderRadius: 10,
  border: "1px solid #e5e7eb",
  background: "#f9fafb",
  cursor: "pointer",
} as const;

const input = {
  padding: "8px 12px",
  borderRadius: 10,
  border: "1px solid #e5e7eb",
} as const;

const select = input;

const roles: Array<UserItem["role"]> = ["EMPLOYEE", "SUPERVISOR", "ADMIN"];
const roleLabel: Record<UserItem["role"], string> = {
  EMPLOYEE: "Сотрудник",
  SUPERVISOR: "Руководитель",
  ADMIN: "Администратор",
};

export default function UserTable() {
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<string>("");
  const [departmentId, setDepartmentId] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [users, setUsers] = useState<UserItem[]>([]);
  const [total, setTotal] = useState(0);
  const [departments, setDepartments] = useState<Department[]>([]);

  const fetchDepartments = useCallback(async () => {
    try {
      const res = await apiClient.get<Department[]>("/api/admin/departments");
      setDepartments(res.data ?? []);
    } catch (e) {
      console.error("Не удалось получить списки департаментов", e);
    }
  }, []);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string | number> = { page: 1, pageSize: 50 };
      if (query.trim()) params.q = query.trim();
      if (role) params.role = role;
      if (departmentId) params.departmentId = departmentId;

      const res = await apiClient.get<UsersResponse>("/api/admin/users", { params });
      setUsers(res.data.items ?? []);
      setTotal(res.data.total ?? 0);
    } catch (e) {
      console.error("Не удалось загрузить пользователей", e);
    } finally {
      setLoading(false);
    }
  }, [query, role, departmentId]);

  useEffect(() => {
    fetchDepartments();
  }, [fetchDepartments]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const departmentLabel = useCallback(
    (id: string | null) => {
      if (!id) return "—";
      const d = departments.find((x) => x.id === id);
      return d ? d.nameRu : id;
    },
    [departments],
  );

  const onChangeRole = async (id: string, value: UserItem["role"]) => {
    try {
      await apiClient.patch(`/api/admin/users/${id}`, { role: value });
      setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, role: value } : u)));
    } catch (e) {
      console.error("Ошибка смены роли", e);
    }
  };

  const onChangeDepartment = async (id: string, depId: string | null) => {
    try {
      await apiClient.patch(`/api/admin/users/${id}`, { departmentId: depId });
      setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, departmentId: depId } : u)));
    } catch (e) {
      console.error("Ошибка смены департамента", e);
    }
  };

  const onDelete = async (id: string) => {
    if (!confirm("Удалить пользователя?")) return;
    try {
      await apiClient.delete(`/api/admin/users/${id}`);
      setUsers((prev) => prev.filter((u) => u.id !== id));
    } catch (e) {
      console.error("Ошибка удаления", e);
    }
  };

  // Создание (минимально)
  const [newUser, setNewUser] = useState({
    username: "",
    fullName: "",
    iin: "",
    email: "",
    phone: "",
    role: "EMPLOYEE" as UserItem["role"],
    departmentId: "",
    password: "",
  });

  const canCreate = useMemo(() => {
    return (
      newUser.username.trim().length >= 3 &&
      newUser.fullName.trim().length > 0 &&
      /^\d{12}$/.test(newUser.iin.trim())
    );
  }, [newUser]);

  const createUser = async () => {
    try {
      const payload: any = {
        username: newUser.username.trim(),
        fullName: newUser.fullName.trim(),
        iin: newUser.iin.trim(),
        role: newUser.role,
      };
      if (newUser.email.trim()) payload.email = newUser.email.trim();
      if (newUser.phone.trim()) payload.phone = newUser.phone.trim();
      if (newUser.password.trim()) payload.password = newUser.password.trim();
      if (newUser.departmentId) payload.departmentId = newUser.departmentId;

      const res = await apiClient.post<UserItem>("/api/admin/users", payload);
      setUsers((prev) => [res.data, ...prev]);
      setNewUser({ username: "", fullName: "", iin: "", email: "", phone: "", role: "EMPLOYEE", departmentId: "", password: "" });
    } catch (e) {
      console.error("Не удалось создать пользователя", e);
    }
  };

  return (
    <div style={container}>
      <div style={controls}>
        <input
          style={input}
          value={query}
          placeholder="Поиск (ФИО, логин, ИИН)"
          onChange={(e) => setQuery(e.target.value)}
        />
        <select style={select} value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">Роль — все</option>
          {roles.map((r) => (
            <option key={r} value={r}>
              {roleLabel[r]}
            </option>
          ))}
        </select>
        <select style={select} value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
          <option value="">Департамент — все</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.nameRu}
            </option>
          ))}
        </select>
        <button style={button} onClick={fetchUsers} disabled={loading}>
          Обновить
        </button>
        <div style={{ marginLeft: "auto", color: "#6b7280" }}>{loading ? "Загрузка..." : `Найдено: ${total}`}</div>
      </div>

      <div style={{ padding: "1rem", background: "#fff", borderRadius: 16, boxShadow: "0 10px 28px rgba(15,23,42,0.06)" }}>
        <h3 style={{ margin: 0, marginBottom: 8 }}>Создание пользователя</h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 8 }}>
          <input style={input} placeholder="Логин" value={newUser.username} onChange={(e) => setNewUser({ ...newUser, username: e.target.value })} />
          <input style={input} placeholder="ФИО" value={newUser.fullName} onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })} />
          <input style={input} placeholder="ИИН (12)" value={newUser.iin} onChange={(e) => setNewUser({ ...newUser, iin: e.target.value })} />
          <input style={input} placeholder="Email" value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} />
          <input style={input} placeholder="Телефон" value={newUser.phone} onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })} />
          <input style={input} placeholder="Пароль (опц.)" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} />
          <select style={select} value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value as any })}>
            {roles.map((r) => (
              <option key={r} value={r}>
                {roleLabel[r]}
              </option>
            ))}
          </select>
          <select
            style={select}
            value={newUser.departmentId}
            onChange={(e) => setNewUser({ ...newUser, departmentId: e.target.value })}
          >
            <option value="">Без департамента</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nameRu}
              </option>
            ))}
          </select>
          <button style={button} onClick={createUser} disabled={!canCreate}>
            Создать
          </button>
        </div>
      </div>

      <table style={tableStyle}>
        <thead>
          <tr>
            <th style={thTd}>ФИО</th>
            <th style={thTd}>Логин</th>
            <th style={thTd}>ИИН</th>
            <th style={thTd}>Роль</th>
            <th style={thTd}>Департамент</th>
            <th style={thTd}>Действия</th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id}>
              <td style={thTd}>{u.fullName}</td>
              <td style={thTd}>{u.username}</td>
              <td style={thTd}>{u.iin}</td>
              <td style={thTd}>
                <select style={select} value={u.role} onChange={(e) => onChangeRole(u.id, e.target.value as UserItem["role"]) }>
                  {roles.map((r) => (
                    <option key={r} value={r}>
                      {roleLabel[r]}
                    </option>
                  ))}
                </select>
              </td>
              <td style={thTd}>
                <select
                  style={select}
                  value={u.departmentId ?? "__none"}
                  onChange={(e) => onChangeDepartment(u.id, e.target.value === "__none" ? null : e.target.value)}
                >
                  <option value="__none">Без департамента</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.nameRu}
                    </option>
                  ))}
                </select>
              </td>
              <td style={thTd}>
                <button style={button} onClick={() => onDelete(u.id)}>Удалить</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
