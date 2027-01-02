export interface User {
    id: number;
    name: string;
    email: string;
    email_verified_at?: string;
    roles: string[];
    is_developer?: boolean;
    is_active_developer?: boolean;
    permissions?: string[];
    can_batch?: boolean;
    must_change_password?: boolean;
    is_kapten_only?: boolean;
}

export interface RecentNotification {
    id: number;
    notification_type: string;
    title: string;
    message: string;
    reference_type?: string | null;
    reference_id?: number | string | null;
    read_status: boolean;
    created_at?: string | null;
    link?: string | null;
}

export interface WatermarkPayload {
    line1: string;
    line2: string;
    values: {
        ip: string;
        device: string;
        user: string;
        company: string;
        doc_no?: string;
    };
    server_time: string;
    opacity: number;
    speed: number;
    angle: number;
    font_size: number;
    rows: number;
    color: string;
    show_login: boolean;
}

export interface ImpersonationInfo {
    name: string;
    current?: string | null;
}

export type PageProps<
    T extends Record<string, unknown> = Record<string, unknown>,
> = T & {
    auth: {
        user: User;
    };
    unreadNotifications?: number;
    recentNotifications?: RecentNotification[];
    notifCounts?: {
        total: number;
        unread: number;
        reminder: number;
        workflow: number;
    };
    flash?: {
        success?: string | null;
        error?: string | null;
    };
    demoLabel?: string | null;
    impersonating?: ImpersonationInfo | null;
    watermark?: WatermarkPayload | null;
    features?: Record<string, boolean>;
};
