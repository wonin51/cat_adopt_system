// API基础配置
const API_BASE_URL = 'http://localhost:3000/api';

// 工具函数
const PageUtils = {
    // 显示加载提示
    showLoading(message = '加载中...') {
        const loadingEl = document.createElement('div');
        loadingEl.id = 'global-loading';
        loadingEl.innerHTML = `
            <div style="position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.5); z-index: 9999; display: flex; justify-content: center; align-items: center;">
                <div style="background: white; padding: 30px; border-radius: 10px; text-align: center; box-shadow: 0 5px 20px rgba(0,0,0,0.2);">
                    <div class="spinner" style="border: 4px solid #f3f3f3; border-top: 4px solid #66CCFF; border-radius: 50%; width: 40px; height: 40px; animation: spin 1s linear infinite; margin: 0 auto 15px;"></div>
                    <p style="margin: 0; color: #333; font-size: 16px;">${message}</p>
                </div>
            </div>
            <style>
                @keyframes spin {
                    0% { transform: rotate(0deg); }
                    100% { transform: rotate(360deg); }
                }
            </style>
        `;
        document.body.appendChild(loadingEl);
    },

    // 隐藏加载提示
    hideLoading() {
        const loadingEl = document.getElementById('global-loading');
        if (loadingEl) {
            loadingEl.remove();
        }
    },

    // 显示消息提示
    showMessage(message, type = 'info') {
        const messageEl = document.createElement('div');
        messageEl.className = `global-message message-${type}`;
        messageEl.textContent = message;

        messageEl.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: ${type === 'success' ? '#4CAF50' : type === 'error' ? '#f44336' : '#2196F3'};
            color: white;
            padding: 12px 24px;
            border-radius: 4px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.2);
            z-index: 9999;
            animation: slideIn 0.3s ease;
            max-width: 400px;
        `;

        document.body.appendChild(messageEl);

        setTimeout(() => {
            messageEl.style.animation = 'slideOut 0.3s ease';
            setTimeout(() => {
                if (messageEl.parentNode) {
                    document.body.removeChild(messageEl);
                }
            }, 300);
        }, 3000);

        if (!document.getElementById('message-animations')) {
            const style = document.createElement('style');
            style.id = 'message-animations';
            style.textContent = `
                @keyframes slideIn {
                    from {
                        transform: translateX(100%);
                        opacity: 0;
                    }
                    to {
                        transform: translateX(0);
                        opacity: 1;
                    }
                }

                @keyframes slideOut {
                    from {
                        transform: translateX(0);
                        opacity: 1;
                    }
                    to {
                        transform: translateX(100%);
                        opacity: 0;
                    }
                }
            `;
            document.head.appendChild(style);
        }
    },

    // 防抖函数
    debounce(func, wait) {
        let timeout;
        return function executedFunction(...args) {
            const later = () => {
                clearTimeout(timeout);
                func(...args);
            };
            clearTimeout(timeout);
            timeout = setTimeout(later, wait);
        };
    },

    // 格式化日期
    formatDate(date, format = 'YYYY-MM-DD HH:mm') {
        const d = new Date(date);
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        const hours = String(d.getHours()).padStart(2, '0');
        const minutes = String(d.getMinutes()).padStart(2, '0');

        return format
            .replace('YYYY', year)
            .replace('MM', month)
            .replace('DD', day)
            .replace('HH', hours)
            .replace('mm', minutes);
    },

    // 验证手机号
    validatePhone(phone) {
        return /^1[3-9]\d{9}$/.test(phone);
    },

    // 验证邮箱
    validateEmail(email) {
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    },

    // 获取URL参数
    getUrlParam(name) {
        const urlParams = new URLSearchParams(window.location.search);
        return urlParams.get(name);
    }
};

// API请求函数
class ApiClient {
    constructor() {
        this.baseURL = API_BASE_URL;
    }

    async request(endpoint, options = {}) {
        // 构造完整的请求 URL
        const url = `${this.baseURL}${endpoint}`;

        // 默认请求头配置
        const defaultOptions = {
            headers: {
                'Content-Type': 'application/json',
            },
        };

        // --- 修改点：兼容管理员 Token ---
        // 检查是否有管理员 token 或普通 token，并设置 Authorization 头
        const token = localStorage.getItem('admin_token') || localStorage.getItem('token');
        if (token) {
            defaultOptions.headers.Authorization = `Bearer ${token}`;
        }

        // 合并默认配置和用户传入的配置
        const config = {
            ...defaultOptions,
            ...options,
            headers: {
                ...defaultOptions.headers,
                ...options.headers,
            },
        };

        try {
            // 发起请求
            const response = await fetch(url, config);

            // --- 修改点：安全地处理响应 ---
            // 检查响应内容类型
            const contentType = response.headers.get("content-type");
            let data;

            if (contentType && contentType.includes("application/json")) {
                // 如果是 JSON 格式，解析为 JSON
                data = await response.json();
            } else {
                // 如果不是 JSON 格式，提取文本内容
                const text = await response.text();
                data = { message: text || '服务器返回了非JSON格式错误' };
            }

            // 检查响应状态
            if (!response.ok) {
                // 如果是 401 且在后台页面，跳转到登录页面
                if (response.status === 401) {
                    localStorage.removeItem('admin_token');
                    window.location.href = 'login.html';
                }
                // 抛出错误
                throw new Error(data.message || '请求失败');
            }

            // 返回解析后的数据
            return data;
        } catch (error) {
            // 捕获并打印错误
            console.error('API请求错误:', error);
            throw error;
        }
    }

    // 用户相关API
    user = {
        register: (data) => this.request('/user/register', {
            method: 'POST',
            body: JSON.stringify(data)
        }),

        login: (data) => this.request('/user/login', {
            method: 'POST',
            body: JSON.stringify(data)
        }),

        logout: () => this.request('/user/logout', {
            method: 'POST'
        }),

        getProfile: () => this.request('/user/profile'),

        updateProfile: (data) => this.request('/user/profile', {
            method: 'PUT',
            body: JSON.stringify(data)
        }),

        changePassword: (data) => this.request('/user/password', {
            method: 'PUT',
            body: JSON.stringify(data)
        }),

        getAdoptRecords: () => this.request('/user/adopt-records')
    };

    // 管理员相关API
    admin = {
        login: (data) => this.request('/admin/login', {
            method: 'POST',
            body: JSON.stringify(data)
        }),

        // getAdoptApplications: (params = {}) => {
        //     const query = new URLSearchParams(params).toString();
        //     return this.request(`/admin/adopt-applications?${query}`);
        // },
        // getAdoptApplicationDetail: (params) => {
        //     const query = new URLSearchParams(params).toString();
        //     return this.request(`/admin/adopt-application?${query}`);
        // },
        getAdoptApplications: async (params = {}) => {
            const query = new URLSearchParams(params).toString();
            const response = await fetch(`${API_BASE_URL}/admin/adopt-applications?${query}`, {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('admin_token')}`,
                    'Cache-Control': 'no-cache, no-store, must-revalidate',
                    'Pragma': 'no-cache'
                }
            });
            return response.json();
        },

        getAdoptApplicationDetail: async (params) => {
            // 添加时间戳防止缓存
            const queryParams = {
                ...params,
                _t: new Date().getTime()  // 时间戳参数
            };
            const query = new URLSearchParams(queryParams).toString();
            const response = await fetch(`${API_BASE_URL}/admin/adopt-application?${query}`, {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('admin_token')}`,
                    'Cache-Control': 'no-cache, no-store, must-revalidate',
                    'Pragma': 'no-cache'
                },
                cache: 'no-store'  // 明确指定不缓存
            });
            return response.json();
        },

        processAdoptApplication: (id, data) =>
            this.request(`/admin/adopt-applications/${id}`, {
                method: 'PUT',
                body: JSON.stringify(data)
            }),

        // addCat: (formData) => this.request('/admin/cats', {
        //     method: 'POST',
        //     body: formData,
        //     headers: {} // 由浏览器自动设置Content-Type为multipart/form-data
        // }),
        //
        // updateCat: (id, formData) => this.request(`/admin/cats/${id}`, {
        //     method: 'PUT',
        //     body: formData,
        //     headers: {}
        // }),
        addCat: (data) => this.request('/admin/cats', {
            method: 'POST',
            body: JSON.stringify(data),
            headers: {
                'Content-Type': 'application/json'
            }
        }),

        updateCat: (id, data) => this.request(`/admin/cats/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data),
            headers: {
                'Content-Type': 'application/json'
            }
        }),

        deleteCat: (id) => this.request(`/admin/cats/${id}`, {
            method: 'DELETE'
        }),

        getStats: () => this.request('/stats')
    };

    // 猫咪相关API
    cats = {
        getList: (params = {}) => {
            const query = new URLSearchParams(params).toString();
            return this.request(`/cats?${query}`);
        },

        getDetail: (id) => this.request(`/cats/${id}`),

        getStories: (params = {}) => {
            const query = new URLSearchParams(params).toString();
            // 修复：使用正确的路径 /cats/stories
            return this.request(`/cats/stories?${query}`);
        }
    };

    // 领养相关API
    adopt = {
        apply: (data) => this.request('/adopt/apply', {
            method: 'POST',
            body: JSON.stringify(data)
        })
    };

    // 收藏相关API
    favorites = {
        add: (data) => this.request('/favorites', {
            method: 'POST',
            body: JSON.stringify(data)
        }),

        getList: () => this.request('/favorites'),

        remove: (cat_id) => this.request(`/favorites/${cat_id}`, {
            method: 'DELETE'
        })
    };
}

// 创建全局API实例
const api = new ApiClient();

// 检查登录状态
const checkAuth = () => {
    const token = localStorage.getItem('token');
    const userInfo = JSON.parse(localStorage.getItem('userInfo') || 'null');

    return {
        isLoggedIn: !!token && !!userInfo,
        userInfo
    };
};

// 全局登出函数
const logout = async () => {
    try {
        await api.user.logout();
    } catch (error) {
        console.error('退出错误:', error);
    } finally {
        localStorage.removeItem('token');
        localStorage.removeItem('userInfo');
        localStorage.removeItem('admin_token');
        localStorage.removeItem('adminInfo');
        window.location.href = 'login.html';
    }
};

// 全局错误处理
window.addEventListener('error', (event) => {
    console.error('全局错误:', event.error);
    PageUtils.showMessage('发生未知错误，请刷新页面重试', 'error');
});

// 未捕获的Promise错误
window.addEventListener('unhandledrejection', (event) => {
    console.error('未处理的Promise错误:', event.reason);
    PageUtils.showMessage('操作失败，请稍后重试', 'error');
});

// 暴露全局对象
window.api = api;
window.PageUtils = PageUtils;
window.checkAuth = checkAuth;
window.logout = logout;