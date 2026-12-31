import type { ThemeConfig } from 'antd';
import dayjs from 'dayjs';
import 'dayjs/locale/id';

dayjs.locale('id');

// Palet resmi Teratai Sejahtera Line — diturunkan dari logo perusahaan:
// biru samudra (#1D4E9E), cyan ombak (#0A9ADB), navy (#0B223D), dan abu netral.
export const BT_WHITE = '#FFFFFF';
export const BT_NAVY = '#0B223D';
export const BT_PRIMARY = '#1D4E9E';
export const BT_PRIMARY_HOVER = '#173F82';
export const BT_PRIMARY_ACTIVE = '#12336B';
export const BT_ACCENT = '#0A9ADB';
export const BT_INK = '#0F172A';
export const BT_MUTED = '#5B6B82';
export const BT_SUBTLE = '#8796AA';
export const BT_APPBG = '#F3F6FA';
export const BT_SURFACE_MUTED = '#F8FAFC';
export const BT_HAIRLINE = '#E2E8F0';
export const BT_HAIRLINE_SOFT = '#EEF2F7';
export const BT_SOFT_PRIMARY = '#EEF4FC';
export const BT_NAVY_TINT = '#E8EEF6';
export const BT_OK = '#15803D';
export const BT_WARN = '#B45309';
export const BT_DANGER = '#C0262D';
export const BT_INFO = '#1D4E9E';

const FONT_SANS = "'Plus Jakarta Sans', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif";
const FONT_MONO = "'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

const theme: ThemeConfig = {
    token: {
        colorPrimary: BT_PRIMARY,
        colorSuccess: BT_OK,
        colorWarning: BT_WARN,
        colorError: BT_DANGER,
        colorInfo: BT_INFO,
        colorBgLayout: BT_APPBG,
        colorBgContainer: BT_WHITE,
        colorBgElevated: BT_WHITE,
        colorBorder: BT_HAIRLINE,
        colorBorderSecondary: BT_HAIRLINE_SOFT,
        colorSplit: BT_HAIRLINE_SOFT,
        colorText: BT_INK,
        colorTextSecondary: BT_MUTED,
        colorTextTertiary: BT_SUBTLE,
        colorTextQuaternary: '#A6B2C2',
        colorFillAlter: BT_SURFACE_MUTED,
        colorFillSecondary: '#EEF2F7',
        borderRadius: 10,
        borderRadiusLG: 16,
        borderRadiusSM: 8,
        fontFamily: FONT_SANS,
        fontFamilyCode: FONT_MONO,
        fontSize: 13.5,
        colorLink: BT_PRIMARY,
        colorLinkHover: BT_PRIMARY_HOVER,
        colorLinkActive: BT_PRIMARY_ACTIVE,
        controlHeight: 40,
        controlHeightLG: 44,
        controlHeightSM: 32,
        controlOutlineWidth: 3,
        controlOutline: 'rgba(29,78,158,0.12)',
        boxShadow: '0 16px 48px -16px rgba(15,23,42,0.24), 0 2px 6px rgba(15,23,42,0.05)',
        boxShadowSecondary: '0 12px 32px -14px rgba(15,23,42,0.22), 0 2px 4px rgba(15,23,42,0.04)',
        wireframe: false,
    },
    components: {
        Button: {
            controlHeight: 40,
            controlHeightLG: 44,
            controlHeightSM: 32,
            borderRadius: 10,
            borderRadiusLG: 11,
            borderRadiusSM: 8,
            fontWeight: 600,
            primaryShadow: '0 6px 16px -8px rgba(29,78,158,0.45)',
            defaultShadow: 'none',
            dangerShadow: '0 6px 16px -8px rgba(192,38,45,0.40)',
            paddingInline: 16,
            contentFontSize: 13.5,
        },
        Card: {
            borderRadiusLG: 16,
            headerFontSize: 14,
            paddingLG: 20,
            colorBorderSecondary: BT_HAIRLINE_SOFT,
        },
        Table: {
            borderRadius: 14,
            headerBg: '#F8FAFC',
            headerColor: BT_MUTED,
            headerSplitColor: 'transparent',
            rowHoverBg: '#F6F9FD',
            borderColor: BT_HAIRLINE_SOFT,
            cellPaddingBlock: 12,
            cellPaddingInline: 20,
            cellPaddingBlockMD: 12,
            cellPaddingInlineMD: 20,
            cellPaddingBlockSM: 10,
            cellPaddingInlineSM: 20,
            headerBorderRadius: 12,
            footerBg: '#F8FAFC',
        },
        Input: {
            controlHeight: 40,
            controlHeightLG: 44,
            borderRadius: 10,
            activeBorderColor: BT_PRIMARY,
            hoverBorderColor: '#94A3B8',
            activeShadow: '0 0 0 3px rgba(29,78,158,0.12)',
            paddingInline: 12,
            colorBgContainer: BT_WHITE,
            activeBg: BT_WHITE,
            hoverBg: BT_WHITE,
        },
        InputNumber: {
            controlHeight: 40,
            controlHeightLG: 44,
            borderRadius: 10,
            activeBorderColor: BT_PRIMARY,
            hoverBorderColor: '#94A3B8',
            activeShadow: '0 0 0 3px rgba(29,78,158,0.12)',
        },
        Select: {
            controlHeight: 40,
            controlHeightLG: 44,
            borderRadius: 10,
            optionSelectedBg: BT_SOFT_PRIMARY,
            optionSelectedColor: BT_PRIMARY,
            optionActiveBg: '#F5F8FD',
            selectorBg: BT_WHITE,
        },
        DatePicker: {
            controlHeight: 40,
            controlHeightLG: 44,
            borderRadius: 10,
            activeBorderColor: BT_PRIMARY,
            hoverBorderColor: '#94A3B8',
            activeShadow: '0 0 0 3px rgba(29,78,158,0.12)',
        },
        Menu: {
            itemBg: 'transparent',
            subMenuItemBg: 'transparent',
            itemColor: BT_MUTED,
            itemHoverColor: BT_INK,
            itemHoverBg: BT_SURFACE_MUTED,
            itemSelectedBg: BT_SOFT_PRIMARY,
            itemSelectedColor: BT_PRIMARY,
            itemActiveBg: BT_SOFT_PRIMARY,
            iconSize: 18,
            collapsedIconSize: 18,
            itemBorderRadius: 10,
            itemMarginInline: 8,
            itemPaddingInline: 12,
        },
        Tabs: {
            itemSelectedColor: BT_PRIMARY,
            itemHoverColor: BT_PRIMARY_HOVER,
            itemActiveColor: BT_PRIMARY,
            inkBarColor: BT_PRIMARY,
            titleFontSize: 13.5,
            cardBg: BT_SURFACE_MUTED,
            cardGutter: 6,
            horizontalItemPadding: '10px 4px',
        },
        Tag: {
            borderRadiusSM: 9999,
            defaultBg: BT_SURFACE_MUTED,
            defaultColor: BT_MUTED,
        },
        Modal: {
            borderRadiusLG: 16,
            titleFontSize: 16,
            contentBg: BT_WHITE,
            headerBg: BT_WHITE,
            footerBg: '#F8FAFC',
        },
        Drawer: {
            paddingLG: 24,
        },
        Statistic: {
            titleFontSize: 12,
            contentFontSize: 26,
        },
        Badge: {
            dotSize: 8,
        },
        Form: {
            labelColor: BT_INK,
            labelFontSize: 13,
            itemMarginBottom: 18,
            verticalLabelPadding: '0 0 6px',
        },
        Tooltip: {
            borderRadius: 8,
            colorBgSpotlight: BT_INK,
            fontSize: 12,
        },
        Pagination: {
            itemActiveBg: BT_PRIMARY,
            itemBg: BT_WHITE,
            itemSize: 32,
            colorPrimary: '#FFFFFF',
            colorPrimaryHover: '#FFFFFF',
        },
        Dropdown: {
            borderRadiusLG: 12,
            controlItemBgHover: '#F5F8FD',
            controlItemBgActive: BT_SOFT_PRIMARY,
            paddingBlock: 5,
        },
        Progress: {
            defaultColor: BT_PRIMARY,
            remainingColor: '#E9EEF5',
        },
        Alert: {
            borderRadiusLG: 12,
            withDescriptionPadding: '14px 16px',
        },
        Segmented: {
            itemSelectedBg: BT_PRIMARY,
            itemSelectedColor: '#FFFFFF',
            trackBg: '#F1F5F9',
            borderRadius: 10,
        },
        Descriptions: {
            labelBg: BT_SURFACE_MUTED,
            titleMarginBottom: 12,
        },
        Skeleton: {
            gradientFromColor: 'rgba(148,163,184,0.14)',
            gradientToColor: 'rgba(148,163,184,0.26)',
        },
        Empty: {
            colorTextDescription: BT_MUTED,
        },
    },
};

// Tema khusus rail sidebar (latar navy, aksen cyan) untuk komponen Ant Design di dalam sidebar.
export const sidebarTheme: ThemeConfig = {
    ...theme,
    token: {
        ...theme.token!,
        colorBgContainer: BT_NAVY,
        colorBgElevated: '#102B4A',
        colorText: '#E7EEF7',
        colorTextSecondary: '#A9BBD0',
        colorBorder: 'rgba(255,255,255,0.10)',
        colorBorderSecondary: 'rgba(255,255,255,0.08)',
    },
    components: {
        ...theme.components!,
        Menu: {
            ...theme.components!.Menu!,
            itemBg: 'transparent',
            itemColor: '#B9C9DB',
            itemHoverColor: '#FFFFFF',
            itemHoverBg: 'rgba(255,255,255,0.06)',
            itemSelectedBg: 'rgba(10,154,219,0.18)',
            itemSelectedColor: '#FFFFFF',
            itemActiveBg: 'rgba(10,154,219,0.22)',
        },
    },
};

export default theme;
