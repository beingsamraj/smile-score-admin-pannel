import {
  AdminUser,
  AuthResponse,
  Employee,
  EmployeeCreateInput,
  EmployeeUpdateInput,
  EmployeeSummary,
  EmployeePaginated,
  DepartmentTransferInput,
  FactoryTransferInput,
  TransferHistory,
  FaceEnrollmentResponse,
  RecognitionLog,
  Factory,
  FactoryCreateInput,
  FactoryUpdateInput,
  Department,
  DepartmentCreateInput,
  DepartmentUpdateInput,
  HRAccount,
  HRCreateInput,
  HRUpdateInput,
  HRResetPasswordInput,
  ApiResponseSuccess,
} from "@/types/api";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000/api/v1";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function getAuthHeader(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const token = localStorage.getItem("admin_access_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const url = `${API_BASE_URL}${endpoint}`;
  const headers = {
    "Content-Type": "application/json",
    ...getAuthHeader(),
    ...options.headers,
  };

  try {
    const response = await fetch(url, {
      ...options,
      headers,
    });

    if (response.status === 401) {
      if (typeof window !== "undefined") {
        localStorage.removeItem("admin_access_token");
        localStorage.removeItem("admin_user");
        window.dispatchEvent(new Event("auth:unauthorized"));
      }
      throw new ApiError("Invalid credentials or session expired.", 401);
    }

    if (!response.ok) {
      const errorBody = await response.json().catch(() => ({}));
      const message =
        errorBody.detail ||
        errorBody.message ||
        `Request failed with status ${response.status}`;
      throw new ApiError(message, response.status);
    }

    return await response.json();
  } catch (error: unknown) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(
      `FastAPI Backend unreachable at ${API_BASE_URL}. Ensure backend service is running.`,
      503
    );
  }
}

export const api = {
  // Auth
  login: async (identifier: string, password: string): Promise<AuthResponse> => {
    const response = await request<Record<string, unknown>>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ username: identifier, password }),
    });

    if (response.access_token) {
      return response as unknown as AuthResponse;
    }

    if (response.user && typeof response.user === "object") {
      const u = response.user as Record<string, unknown>;
      const token = (u.token as string) || (response.token as string) || "";
      return {
        access_token: token,
        token_type: "bearer",
        user: {
          id: (u.user_id as string) || (u.id as string) || "admin",
          email: (u.email as string) || (u.username as string) || identifier,
          name: (u.full_name as string) || (u.username as string) || "Administrator",
          role: (u.user_role as "admin") || "admin",
        },
      };
    }

    throw new ApiError("Unexpected response structure from login API", 500);
  },

  getCurrentAdmin: async (): Promise<AdminUser> => {
    return request<AdminUser>("/auth/me");
  },

  // -------------------------------------------------------------
  // Factory Management APIs
  // -------------------------------------------------------------
  getFactories: async (search?: string, status?: "all" | "active" | "inactive"): Promise<Factory[]> => {
    const params = new URLSearchParams();
    if (search) params.append("search", search);
    if (status && status !== "all") params.append("status", status);
    const qs = params.toString() ? `?${params.toString()}` : "";
    return request<Factory[]>(`/factories${qs}`);
  },

  getFactoryById: async (id: string): Promise<Factory> => {
    return request<Factory>(`/factories/${id}`);
  },

  createFactory: async (data: FactoryCreateInput): Promise<Factory> => {
    return request<Factory>("/factories", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  updateFactory: async (id: string, data: FactoryUpdateInput): Promise<Factory> => {
    return request<Factory>(`/factories/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  },

  toggleFactoryStatus: async (id: string, isActive: boolean): Promise<Factory> => {
    return request<Factory>(`/factories/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ is_active: isActive }),
    });
  },

  deleteFactory: async (id: string): Promise<ApiResponseSuccess> => {
    return request<ApiResponseSuccess>(`/factories/${id}`, {
      method: "DELETE",
    });
  },

  getFactoryDepartments: async (id: string): Promise<Department[]> => {
    return request<Department[]>(`/factories/${id}/departments`);
  },

  getFactoryHRAccounts: async (id: string): Promise<HRAccount[]> => {
    return request<HRAccount[]>(`/factories/${id}/hr`);
  },

  // -------------------------------------------------------------
  // Department Management APIs
  // -------------------------------------------------------------
  getDepartments: async (
    factoryId?: string,
    status?: "all" | "active" | "inactive",
    search?: string
  ): Promise<Department[]> => {
    const params = new URLSearchParams();
    if (factoryId) params.append("factory_id", factoryId);
    if (status && status !== "all") params.append("status", status);
    if (search) params.append("search", search);
    const qs = params.toString() ? `?${params.toString()}` : "";
    return request<Department[]>(`/departments${qs}`);
  },

  getDepartmentById: async (id: string): Promise<Department> => {
    return request<Department>(`/departments/${id}`);
  },

  createDepartment: async (data: DepartmentCreateInput): Promise<Department> => {
    return request<Department>("/departments", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  updateDepartment: async (id: string, data: DepartmentUpdateInput): Promise<Department> => {
    return request<Department>(`/departments/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  },

  toggleDepartmentStatus: async (id: string, isActive: boolean): Promise<Department> => {
    return request<Department>(`/departments/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ is_active: isActive }),
    });
  },

  deleteDepartment: async (id: string): Promise<ApiResponseSuccess> => {
    return request<ApiResponseSuccess>(`/departments/${id}`, {
      method: "DELETE",
    });
  },

  // -------------------------------------------------------------
  // HR Management APIs
  // -------------------------------------------------------------
  getHRAccounts: async (
    factoryId?: string,
    departmentId?: string,
    status?: "all" | "active" | "inactive",
    search?: string
  ): Promise<HRAccount[]> => {
    const params = new URLSearchParams();
    if (factoryId) params.append("factory_id", factoryId);
    if (departmentId) params.append("department_id", departmentId);
    if (status && status !== "all") params.append("status", status);
    if (search) params.append("search", search);
    const qs = params.toString() ? `?${params.toString()}` : "";
    return request<HRAccount[]>(`/hr${qs}`);
  },

  getHRById: async (id: string): Promise<HRAccount> => {
    return request<HRAccount>(`/hr/${id}`);
  },

  createHR: async (data: HRCreateInput): Promise<HRAccount> => {
    return request<HRAccount>("/hr", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  updateHR: async (id: string, data: HRUpdateInput): Promise<HRAccount> => {
    return request<HRAccount>(`/hr/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  },

  toggleHRStatus: async (id: string, isActive: boolean): Promise<HRAccount> => {
    return request<HRAccount>(`/hr/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ is_active: isActive }),
    });
  },

  resetHRPassword: async (id: string, data: HRResetPasswordInput): Promise<ApiResponseSuccess> => {
    return request<ApiResponseSuccess>(`/hr/${id}/reset-password`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  },

  deleteHR: async (id: string): Promise<ApiResponseSuccess> => {
    return request<ApiResponseSuccess>(`/hr/${id}`, {
      method: "DELETE",
    });
  },

  // -------------------------------------------------------------
  // Employees & Transfers Management APIs
  // -------------------------------------------------------------
  getEmployeeSummary: async (): Promise<EmployeeSummary> => {
    return request<EmployeeSummary>("/employees/summary");
  },

  getEmployees: async (options?: {
    search?: string;
    factory_id?: string;
    department_id?: string;
    hr_id?: string;
    status?: "all" | "active" | "inactive";
    page?: number;
    size?: number;
  }): Promise<EmployeePaginated> => {
    const params = new URLSearchParams();
    if (options?.search) params.append("search", options.search);
    if (options?.factory_id) params.append("factory_id", options.factory_id);
    if (options?.department_id) params.append("department_id", options.department_id);
    if (options?.hr_id) params.append("hr_id", options.hr_id);
    if (options?.status && options.status !== "all") params.append("status", options.status);
    if (options?.page) params.append("page", options.page.toString());
    if (options?.size) params.append("size", options.size.toString());

    const qs = params.toString() ? `?${params.toString()}` : "";
    return request<EmployeePaginated>(`/employees${qs}`);
  },

  getEmployeeById: async (id: string): Promise<Employee> => {
    return request<Employee>(`/employees/${id}`);
  },

  createEmployee: async (data: EmployeeCreateInput): Promise<Employee> => {
    return request<Employee>("/employees", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  updateEmployee: async (id: string, data: EmployeeUpdateInput): Promise<Employee> => {
    return request<Employee>(`/employees/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  },

  toggleEmployeeActive: async (id: string, isActive: boolean): Promise<Employee> => {
    return request<Employee>(`/employees/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ is_active: isActive }),
    });
  },

  deleteEmployee: async (id: string): Promise<ApiResponseSuccess> => {
    return request<ApiResponseSuccess>(`/employees/${id}`, {
      method: "DELETE",
    });
  },

  transferDepartment: async (id: string, data: DepartmentTransferInput): Promise<Employee> => {
    return request<Employee>(`/employees/${id}/transfer/department`, {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  transferFactory: async (id: string, data: FactoryTransferInput): Promise<Employee> => {
    return request<Employee>(`/employees/${id}/transfer/factory`, {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  getTransferHistory: async (id: string): Promise<TransferHistory[]> => {
    return request<TransferHistory[]>(`/employees/${id}/transfer-history`);
  },

  enrollFaceSamples: async (
    employeeId: string,
    sampleBlobs: Blob[]
  ): Promise<FaceEnrollmentResponse> => {
    const url = `${API_BASE_URL}/employees/${employeeId}/enroll-face`;
    const formData = new FormData();
    sampleBlobs.forEach((blob, idx) => {
      formData.append("files", blob, `sample_${idx + 1}.jpg`);
    });

    const response = await fetch(url, {
      method: "POST",
      headers: {
        ...getAuthHeader(),
      },
      body: formData,
    });

    if (response.status === 401) {
      if (typeof window !== "undefined") {
        localStorage.removeItem("admin_access_token");
        window.dispatchEvent(new Event("auth:unauthorized"));
      }
      throw new ApiError("Session expired or unauthorized.", 401);
    }

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new ApiError(
        err.detail || err.message || "Failed to enroll face samples on backend.",
        response.status
      );
    }

    return await response.json();
  },

  revokeFaceEnrollment: async (employeeId: string): Promise<{ success: boolean; message: string }> => {
    return request<{ success: boolean; message: string }>(`/employees/${employeeId}/enroll-face`, {
      method: "DELETE",
    });
  },

  getRecognitionLogs: async (limit = 50): Promise<RecognitionLog[]> => {
    return request<RecognitionLog[]>(`/recognition/logs?limit=${limit}`);
  },

  // -------------------------------------------------------------
  // Dedicated Face Management APIs
  // -------------------------------------------------------------
  getFaceSummary: async (): Promise<import("@/types/api").FaceSummary> => {
    return request<import("@/types/api").FaceSummary>("/faces/summary");
  },

  getFaceRoster: async (options?: {
    factory_id?: string;
    department_id?: string;
    status?: "all" | "enrolled" | "pending";
    search?: string;
  }): Promise<import("@/types/api").FaceEmployeeItem[]> => {
    const params = new URLSearchParams();
    if (options?.factory_id) params.append("factory_id", options.factory_id);
    if (options?.department_id) params.append("department_id", options.department_id);
    if (options?.status && options.status !== "all") params.append("status", options.status);
    if (options?.search) params.append("search", options.search);
    const qs = params.toString() ? `?${params.toString()}` : "";
    return request<import("@/types/api").FaceEmployeeItem[]>(`/faces${qs}`);
  },

  getFaceTemplates: async (employeeId: string): Promise<import("@/types/api").FaceTemplate[]> => {
    return request<import("@/types/api").FaceTemplate[]>(`/faces/${employeeId}/templates`);
  },

  enrollFaceBatch: async (
    employeeId: string,
    samples: import("@/types/api").FaceSampleInput[]
  ): Promise<ApiResponseSuccess> => {
    return request<ApiResponseSuccess>(`/faces/enroll/${employeeId}`, {
      method: "POST",
      body: JSON.stringify({ samples }),
    });
  },

  deleteFaceBiometrics: async (employeeId: string): Promise<ApiResponseSuccess> => {
    return request<ApiResponseSuccess>(`/faces/${employeeId}`, {
      method: "DELETE",
    });
  },

  verifyFace: async (
    employeeId: string,
    imageBase64: string
  ): Promise<import("@/types/api").FaceVerifyResult> => {
    return request<import("@/types/api").FaceVerifyResult>("/faces/verify", {
      method: "POST",
      body: JSON.stringify({ employee_id: employeeId, image_base64: imageBase64 }),
    });
  },

  identifyFace: async (
    imageBase64: string,
    threshold: number = 0.65
  ): Promise<import("@/types/api").FaceIdentifyResult> => {
    return request<import("@/types/api").FaceIdentifyResult>("/faces/identify", {
      method: "POST",
      body: JSON.stringify({ image_base64: imageBase64, threshold }),
    });
  },

  // -------------------------------------------------------------
  // Dedicated Fingerprint Management & SDK APIs
  // -------------------------------------------------------------
  getFingerprintSummary: async (): Promise<import("@/types/api").FingerprintSummary> => {
    return request<import("@/types/api").FingerprintSummary>("/fingerprints/summary");
  },

  getFingerprintRoster: async (options?: {
    factory_id?: string;
    department_id?: string;
    status?: "all" | "enrolled" | "pending";
    search?: string;
  }): Promise<import("@/types/api").FingerprintEmployeeItem[]> => {
    const params = new URLSearchParams();
    if (options?.factory_id) params.append("factory_id", options.factory_id);
    if (options?.department_id) params.append("department_id", options.department_id);
    if (options?.status && options.status !== "all") params.append("status", options.status);
    if (options?.search) params.append("search", options.search);
    const qs = params.toString() ? `?${params.toString()}` : "";
    return request<import("@/types/api").FingerprintEmployeeItem[]>(`/fingerprints${qs}`);
  },

  getFingerprintRecords: async (
    employeeId: string
  ): Promise<import("@/types/api").FingerprintRecord[]> => {
    return request<import("@/types/api").FingerprintRecord[]>(`/fingerprints/${employeeId}/records`);
  },

  enrollFingerprintBatch: async (
    employeeId: string,
    samples: import("@/types/api").FingerprintSampleInput[]
  ): Promise<ApiResponseSuccess> => {
    return request<ApiResponseSuccess>(`/fingerprints/enroll/${employeeId}`, {
      method: "POST",
      body: JSON.stringify({ samples }),
    });
  },

  deleteFingerprintBiometrics: async (employeeId: string): Promise<ApiResponseSuccess> => {
    return request<ApiResponseSuccess>(`/fingerprints/${employeeId}`, {
      method: "DELETE",
    });
  },

  deleteFingerprintRecord: async (recordId: string): Promise<ApiResponseSuccess> => {
    return request<ApiResponseSuccess>(`/fingerprints/records/${recordId}`, {
      method: "DELETE",
    });
  },

  verifyFingerprint: async (payload: {
    employee_id: string;
    image_base64?: string;
    raw_template_data?: string;
    threshold?: number;
  }): Promise<import("@/types/api").FingerprintVerifyResult> => {
    return request<import("@/types/api").FingerprintVerifyResult>("/fingerprints/verify", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  identifyFingerprint: async (payload: {
    image_base64?: string;
    raw_template_data?: string;
    threshold?: number;
  }): Promise<import("@/types/api").FingerprintIdentifyResult> => {
    return request<import("@/types/api").FingerprintIdentifyResult>("/fingerprints/identify", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  simulateScannerCapture: async (payload: {
    seed_key: string;
    scan_variation: number;
    finger_index: number;
    finger_name: string;
    device_name?: string;
  }): Promise<import("@/types/api").ScannerCapturePayload> => {
    return request<import("@/types/api").ScannerCapturePayload>("/fingerprints/scanner/simulate", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  // -------------------------------------------------------------
  // Emotion Monitoring & Kiosk Ingestion APIs
  // -------------------------------------------------------------
  getEmotionSummary: async (options?: {
    factory_id?: string;
    department_id?: string;
    employee_id?: string;
    emotion?: string;
    status?: string;
    search?: string;
    start_date?: string;
    end_date?: string;
  }): Promise<import("@/types/api").EmotionSummary> => {
    const params = new URLSearchParams();
    if (options?.factory_id) params.append("factory_id", options.factory_id);
    if (options?.department_id) params.append("department_id", options.department_id);
    if (options?.employee_id) params.append("employee_id", options.employee_id);
    if (options?.emotion && options.emotion !== "all") params.append("emotion", options.emotion);
    if (options?.status && options.status !== "all") params.append("status", options.status);
    if (options?.search) params.append("search", options.search);
    if (options?.start_date) params.append("start_date", options.start_date);
    if (options?.end_date) params.append("end_date", options.end_date);
    const qs = params.toString() ? `?${params.toString()}` : "";
    return request<import("@/types/api").EmotionSummary>(`/recognition/summary${qs}`);
  },

  getEmotionHistory: async (options?: {
    factory_id?: string;
    department_id?: string;
    employee_id?: string;
    emotion?: string;
    status?: string;
    search?: string;
    start_date?: string;
    end_date?: string;
    page?: number;
    size?: number;
  }): Promise<import("@/types/api").EmotionPaginated> => {
    const params = new URLSearchParams();
    if (options?.factory_id) params.append("factory_id", options.factory_id);
    if (options?.department_id) params.append("department_id", options.department_id);
    if (options?.employee_id) params.append("employee_id", options.employee_id);
    if (options?.emotion && options.emotion !== "all") params.append("emotion", options.emotion);
    if (options?.status && options.status !== "all") params.append("status", options.status);
    if (options?.search) params.append("search", options.search);
    if (options?.start_date) params.append("start_date", options.start_date);
    if (options?.end_date) params.append("end_date", options.end_date);
    if (options?.page) params.append("page", options.page.toString());
    if (options?.size) params.append("size", options.size.toString());
    const qs = params.toString() ? `?${params.toString()}` : "";
    return request<import("@/types/api").EmotionPaginated>(`/recognition/history${qs}`);
  },

  getEmployeeEmotionHistory: async (employeeId: string, limit = 50): Promise<RecognitionLog[]> => {
    return request<RecognitionLog[]>(`/recognition/employees/${employeeId}/history?limit=${limit}`);
  },

  captureEmotionLog: async (
    payload: import("@/types/api").EmotionCaptureInput
  ): Promise<RecognitionLog> => {
    return request<RecognitionLog>("/recognition/capture", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  analyzeCameraEmotion: async (payload: {
    image_base64: string;
    employee_id?: string;
    verification_method?: string;
    device_id?: string;
    notes?: string;
  }): Promise<import("@/types/api").CameraAnalyzeResult> => {
    return request<import("@/types/api").CameraAnalyzeResult>("/recognition/analyze-camera", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  deleteEmotionLog: async (logId: string): Promise<ApiResponseSuccess> => {
    return request<ApiResponseSuccess>(`/recognition/logs/${logId}`, {
      method: "DELETE",
    });
  },

  // -------------------------------------------------------------
  // Smile Score Dashboard & Analytics APIs
  // -------------------------------------------------------------
  getDashboardSummary: async (): Promise<Record<string, number>> => {
    return request<Record<string, number>>("/dashboard/summary");
  },

  getDashboardAnalytics: async (
    period: "daily" | "weekly" | "monthly" = "daily",
    factoryId?: string
  ): Promise<import("@/types/api").DashboardAnalytics> => {
    const params = new URLSearchParams({ period });
    if (factoryId) params.append("factory_id", factoryId);
    return request<import("@/types/api").DashboardAnalytics>(
      `/dashboard/analytics?${params.toString()}`
    );
  },

  // -------------------------------------------------------------
  // Reports & Exports APIs
  // -------------------------------------------------------------
  getReportPreview: async (options: {
    report_type: import("@/types/api").ReportType;
    factory_id?: string;
    department_id?: string;
    start_date?: string;
    end_date?: string;
    search?: string;
    limit?: number;
  }): Promise<import("@/types/api").ReportPreview> => {
    const params = new URLSearchParams({ report_type: options.report_type });
    if (options.factory_id) params.append("factory_id", options.factory_id);
    if (options.department_id) params.append("department_id", options.department_id);
    if (options.start_date) params.append("start_date", options.start_date);
    if (options.end_date) params.append("end_date", options.end_date);
    if (options.search) params.append("search", options.search);
    if (options.limit) params.append("limit", options.limit.toString());
    return request<import("@/types/api").ReportPreview>(`/reports/preview?${params.toString()}`);
  },

  downloadReport: async (options: {
    report_type: import("@/types/api").ReportType;
    export_format: import("@/types/api").ExportFormat;
    factory_id?: string;
    department_id?: string;
    start_date?: string;
    end_date?: string;
    search?: string;
  }): Promise<string> => {
    const params = new URLSearchParams({
      report_type: options.report_type,
      export_format: options.export_format,
    });
    if (options.factory_id) params.append("factory_id", options.factory_id);
    if (options.department_id) params.append("department_id", options.department_id);
    if (options.start_date) params.append("start_date", options.start_date);
    if (options.end_date) params.append("end_date", options.end_date);
    if (options.search) params.append("search", options.search);

    const url = `${API_BASE_URL}/reports/export?${params.toString()}`;
    const response = await fetch(url, {
      method: "GET",
      headers: {
        ...getAuthHeader(),
      },
    });

    if (response.status === 401) {
      if (typeof window !== "undefined") {
        localStorage.removeItem("admin_access_token");
        window.dispatchEvent(new Event("auth:unauthorized"));
      }
      throw new ApiError("Session expired or unauthorized.", 401);
    }

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new ApiError(err.detail || "Failed to export report.", response.status);
    }

    const blob = await response.blob();
    const disposition = response.headers.get("content-disposition") || "";
    const match = disposition.match(/filename="?([^"]+)"?/i);
    const ext =
      options.export_format === "excel"
        ? "xlsx"
        : options.export_format === "pdf"
        ? "pdf"
        : "csv";
    const filename = match ? match[1] : `${options.report_type}_report.${ext}`;

    if (typeof window !== "undefined") {
      const blobUrl = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(blobUrl);
    }
    return filename;
  },

  // -------------------------------------------------------------
  // Audit Logs & Admin Security Center APIs
  // -------------------------------------------------------------
  getSecuritySummary: async (): Promise<import("@/types/api").SecuritySummary> => {
    return request<import("@/types/api").SecuritySummary>("/security/summary");
  },

  getAuditLogs: async (options?: {
    action?: string;
    admin_id?: string;
    start_date?: string;
    end_date?: string;
    search?: string;
    page?: number;
    size?: number;
  }): Promise<import("@/types/api").AuditLogPaginated> => {
    const params = new URLSearchParams();
    if (options?.action && options.action !== "all") params.append("action", options.action);
    if (options?.admin_id && options.admin_id !== "all") params.append("admin_id", options.admin_id);
    if (options?.start_date) params.append("start_date", options.start_date);
    if (options?.end_date) params.append("end_date", options.end_date);
    if (options?.search) params.append("search", options.search);
    if (options?.page) params.append("page", options.page.toString());
    if (options?.size) params.append("size", options.size.toString());
    const qs = params.toString() ? `?${params.toString()}` : "";
    return request<import("@/types/api").AuditLogPaginated>(`/security/audit-logs${qs}`);
  },

  getAdmins: async (search?: string): Promise<import("@/types/api").AdminAccount[]> => {
    const qs = search ? `?search=${encodeURIComponent(search)}` : "";
    return request<import("@/types/api").AdminAccount[]>(`/security/admins${qs}`);
  },

  createAdmin: async (
    data: import("@/types/api").AdminCreateInput
  ): Promise<import("@/types/api").AdminAccount> => {
    return request<import("@/types/api").AdminAccount>("/security/admins", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  updateAdmin: async (
    adminId: string,
    data: import("@/types/api").AdminUpdateInput
  ): Promise<import("@/types/api").AdminAccount> => {
    return request<import("@/types/api").AdminAccount>(`/security/admins/${adminId}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  },

  toggleAdminStatus: async (
    adminId: string,
    isActive: boolean
  ): Promise<import("@/types/api").AdminAccount> => {
    return request<import("@/types/api").AdminAccount>(`/security/admins/${adminId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ is_active: isActive }),
    });
  },

  resetAdminPassword: async (adminId: string, newPassword: string): Promise<ApiResponseSuccess> => {
    return request<ApiResponseSuccess>(`/security/admins/${adminId}/reset-password`, {
      method: "PATCH",
      body: JSON.stringify({ new_password: newPassword }),
    });
  },

  deleteAdmin: async (adminId: string): Promise<ApiResponseSuccess> => {
    return request<ApiResponseSuccess>(`/security/admins/${adminId}`, {
      method: "DELETE",
    });
  },
};
