'use client';
"use strict";
var __assign = (this && this.__assign) || function () {
    __assign = Object.assign || function(t) {
        for (var s, i = 1, n = arguments.length; i < n; i++) {
            s = arguments[i];
            for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
                t[p] = s[p];
        }
        return t;
    };
    return __assign.apply(this, arguments);
};
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g = Object.create((typeof Iterator === "function" ? Iterator : Object).prototype);
    return g.next = verb(0), g["throw"] = verb(1), g["return"] = verb(2), typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
var __spreadArray = (this && this.__spreadArray) || function (to, from, pack) {
    if (pack || arguments.length === 2) for (var i = 0, l = from.length, ar; i < l; i++) {
        if (ar || !(i in from)) {
            if (!ar) ar = Array.prototype.slice.call(from, 0, i);
            ar[i] = from[i];
        }
    }
    return to.concat(ar || Array.prototype.slice.call(from));
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.default = ChannelPartners;
var react_1 = require("react");
var channelPartners_1 = require("@/lib/firestore/channelPartners");
var writeActivityLog_1 = require("@/lib/firestore/writeActivityLog");
var AuthContext_1 = require("@/context/AuthContext");
var ShareFormButton_1 = require("./ShareFormButton");
var EMPTY_FORM = {
    name: '',
    phone: '',
    alternatePhone: '',
    email: '',
    password: '',
    companyName: '',
    reraNumber: '',
    aadhaarNumber: '',
    panNumber: '',
    profileImageUrl: '',
    city: '',
    area: '',
    experience: '1–3 years',
    projectsDealt: '',
    status: 'Inactive',
    notes: '',
};
var formatDate = function (ts) {
    if (!ts)
        return '—';
    return ts.toDate().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
};
var statusColor = function (status) {
    if (status === 'Active')
        return 'bg-green-100 text-green-700';
    if (status === 'Inactive')
        return 'bg-red-100 text-red-700';
    return 'bg-yellow-100 text-yellow-700';
};
function ChannelPartners() {
    var _this = this;
    var user = (0, AuthContext_1.useAuth)().user;
    var _a = (0, react_1.useState)([]), partners = _a[0], setPartners = _a[1];
    var _b = (0, react_1.useState)(''), fetchError = _b[0], setFetchError = _b[1];
    var _c = (0, react_1.useState)(''), searchTerm = _c[0], setSearchTerm = _c[1];
    var _d = (0, react_1.useState)(false), showModal = _d[0], setShowModal = _d[1];
    var _e = (0, react_1.useState)(null), editingId = _e[0], setEditingId = _e[1];
    var _f = (0, react_1.useState)(__assign({}, EMPTY_FORM)), form = _f[0], setForm = _f[1];
    var _g = (0, react_1.useState)(false), saving = _g[0], setSaving = _g[1];
    var _h = (0, react_1.useState)(false), uploadingImage = _h[0], setUploadingImage = _h[1];
    var _j = (0, react_1.useState)(null), deleteId = _j[0], setDeleteId = _j[1];
    var _k = (0, react_1.useState)(null), selectedPartner = _k[0], setSelectedPartner = _k[1];
    var _l = (0, react_1.useState)(null), partnerStats = _l[0], setPartnerStats = _l[1];
    var _m = (0, react_1.useState)('partners'), view = _m[0], setView = _m[1];
    var _o = (0, react_1.useState)([]), cpLeads = _o[0], setCpLeads = _o[1];
    var _p = (0, react_1.useState)(new Map()), countsByPartner = _p[0], setCountsByPartner = _p[1];
    var _q = (0, react_1.useState)({ cpLeads: 0, calls: 0, followups: 0 }), overviewTotals = _q[0], setOverviewTotals = _q[1];
    var _r = (0, react_1.useState)(true), overviewLoading = _r[0], setOverviewLoading = _r[1];
    var loadOverview = function () { return __awaiter(_this, void 0, void 0, function () {
        var res, data, map, _i, _a, row, _b;
        var _c, _d, _e;
        return __generator(this, function (_f) {
            switch (_f.label) {
                case 0:
                    setOverviewLoading(true);
                    _f.label = 1;
                case 1:
                    _f.trys.push([1, 4, 5, 6]);
                    return [4 /*yield*/, fetch('/api/channel-partners/overview')];
                case 2:
                    res = _f.sent();
                    if (!res.ok)
                        throw new Error('Failed to load Firebase CP data');
                    return [4 /*yield*/, res.json()];
                case 3:
                    data = _f.sent();
                    setCpLeads((_c = data.leads) !== null && _c !== void 0 ? _c : []);
                    setOverviewTotals((_d = data.totals) !== null && _d !== void 0 ? _d : { cpLeads: 0, calls: 0, followups: 0 });
                    map = new Map();
                    for (_i = 0, _a = ((_e = data.byPartner) !== null && _e !== void 0 ? _e : []); _i < _a.length; _i++) {
                        row = _a[_i];
                        map.set(row.name, row);
                    }
                    setCountsByPartner(map);
                    return [3 /*break*/, 6];
                case 4:
                    _b = _f.sent();
                    setCpLeads([]);
                    setCountsByPartner(new Map());
                    return [3 /*break*/, 6];
                case 5:
                    setOverviewLoading(false);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    var load = function () { return __awaiter(_this, void 0, void 0, function () {
        var data, err_1;
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    _b.trys.push([0, 2, , 3]);
                    return [4 /*yield*/, (0, channelPartners_1.getChannelPartners)()];
                case 1:
                    data = _b.sent();
                    setPartners(data);
                    setFetchError('');
                    return [3 /*break*/, 3];
                case 2:
                    err_1 = _b.sent();
                    setFetchError((_a = err_1.message) !== null && _a !== void 0 ? _a : 'Failed to load channel partners');
                    return [3 /*break*/, 3];
                case 3: return [2 /*return*/];
            }
        });
    }); };
    (0, react_1.useEffect)(function () {
        load();
        loadOverview();
    }, []);
    var getPartnerCounts = function (name) { var _a; return (_a = countsByPartner.get(name.trim())) !== null && _a !== void 0 ? _a : { name: name, leads: 0, new: 0, contacted: 0, converted: 0, calls: 0 }; };
    (0, react_1.useEffect)(function () {
        if (!(selectedPartner === null || selectedPartner === void 0 ? void 0 : selectedPartner.name)) {
            setPartnerStats(null);
            return;
        }
        fetch("/api/analytics/partner?name=".concat(encodeURIComponent(selectedPartner.name), "&range=last-90"))
            .then(function (r) { return (r.ok ? r.json() : null); })
            .then(function (data) { return setPartnerStats(data); })
            .catch(function () { return setPartnerStats(null); });
    }, [selectedPartner]);
    var filtered = partners.filter(function (p) {
        var _a, _b, _c, _d;
        var q = searchTerm.trim().toLowerCase();
        if (!q)
            return true;
        return [p.name, p.phone, (_a = p.email) !== null && _a !== void 0 ? _a : '', (_b = p.companyName) !== null && _b !== void 0 ? _b : '', p.city, (_c = p.aadhaarNumber) !== null && _c !== void 0 ? _c : '', (_d = p.panNumber) !== null && _d !== void 0 ? _d : ''].some(function (v) {
            return v.toLowerCase().includes(q);
        });
    });
    var openAdd = function () {
        setEditingId(null);
        setForm(__assign({}, EMPTY_FORM));
        setShowModal(true);
    };
    var openEdit = function (p) {
        var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l;
        setEditingId(p.id);
        setForm({
            name: p.name,
            phone: p.phone,
            alternatePhone: (_a = p.alternatePhone) !== null && _a !== void 0 ? _a : '',
            email: (_b = p.email) !== null && _b !== void 0 ? _b : '',
            password: (_c = p.password) !== null && _c !== void 0 ? _c : '',
            companyName: (_d = p.companyName) !== null && _d !== void 0 ? _d : '',
            reraNumber: (_e = p.reraNumber) !== null && _e !== void 0 ? _e : '',
            aadhaarNumber: (_f = p.aadhaarNumber) !== null && _f !== void 0 ? _f : '',
            panNumber: (_g = p.panNumber) !== null && _g !== void 0 ? _g : '',
            profileImageUrl: (_h = p.profileImageUrl) !== null && _h !== void 0 ? _h : '',
            city: p.city,
            area: (_j = p.area) !== null && _j !== void 0 ? _j : '',
            experience: p.experience,
            projectsDealt: (_k = p.projectsDealt) !== null && _k !== void 0 ? _k : '',
            status: p.status,
            notes: (_l = p.notes) !== null && _l !== void 0 ? _l : '',
        });
        setShowModal(true);
    };
    var handleImageUpload = function (file) { return __awaiter(_this, void 0, void 0, function () {
        var formData, response, data, imageUrl_1, err_2;
        var _a, _b;
        return __generator(this, function (_c) {
            switch (_c.label) {
                case 0:
                    setUploadingImage(true);
                    _c.label = 1;
                case 1:
                    _c.trys.push([1, 4, 5, 6]);
                    formData = new FormData();
                    formData.append('files', file);
                    return [4 /*yield*/, fetch('/api/upload', { method: 'POST', body: formData })];
                case 2:
                    response = _c.sent();
                    return [4 /*yield*/, response.json()];
                case 3:
                    data = _c.sent();
                    if (!response.ok)
                        throw new Error((data === null || data === void 0 ? void 0 : data.error) || 'Failed to upload image');
                    imageUrl_1 = (_b = (_a = data === null || data === void 0 ? void 0 : data.files) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.url;
                    if (!imageUrl_1)
                        throw new Error('No image URL returned');
                    setForm(function (f) { return (__assign(__assign({}, f), { profileImageUrl: imageUrl_1 })); });
                    return [3 /*break*/, 6];
                case 4:
                    err_2 = _c.sent();
                    alert(err_2.message || 'Failed to upload image');
                    return [3 /*break*/, 6];
                case 5:
                    setUploadingImage(false);
                    return [7 /*endfinally*/];
                case 6: return [2 /*return*/];
            }
        });
    }); };
    var writeCpLog = function (partner_1, logsType_1, details_1) {
        var args_1 = [];
        for (var _i = 3; _i < arguments.length; _i++) {
            args_1[_i - 3] = arguments[_i];
        }
        return __awaiter(_this, __spreadArray([partner_1, logsType_1, details_1], args_1, true), void 0, function (partner, logsType, details, remark) {
            if (remark === void 0) { remark = ''; }
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, (0, writeActivityLog_1.writeActivityLogSafe)({
                            logsType: logsType,
                            details: details,
                            executive: (0, writeActivityLog_1.resolveExecutive)(user),
                            remark: remark,
                            project: partner.projectsDealt || partner.companyName || '',
                            stage: partner.status || '',
                            source: partner.city || '',
                            entityType: 'Channel Partner',
                        })];
                    case 1:
                        _a.sent();
                        return [2 /*return*/];
                }
            });
        });
    };
    var handleSave = function () { return __awaiter(_this, void 0, void 0, function () {
        var payload, existing;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!form.name.trim() || !form.phone.trim() || !form.city.trim())
                        return [2 /*return*/];
                    setSaving(true);
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, , 10, 11]);
                    payload = {
                        name: form.name.trim(),
                        phone: form.phone.trim(),
                        alternatePhone: form.alternatePhone.trim() || undefined,
                        email: form.email.trim() || undefined,
                        password: form.password.trim() || undefined,
                        companyName: form.companyName.trim() || undefined,
                        reraNumber: form.reraNumber.trim() || undefined,
                        aadhaarNumber: form.aadhaarNumber.trim() || undefined,
                        panNumber: form.panNumber.trim() || undefined,
                        profileImageUrl: form.profileImageUrl.trim() || undefined,
                        city: form.city.trim(),
                        area: form.area.trim() || undefined,
                        experience: form.experience,
                        projectsDealt: form.projectsDealt.trim() || undefined,
                        status: form.status,
                        notes: form.notes.trim() || undefined,
                    };
                    if (!editingId) return [3 /*break*/, 4];
                    existing = partners.find(function (p) { return p.id === editingId; });
                    return [4 /*yield*/, (0, channelPartners_1.updateChannelPartner)(editingId, payload)];
                case 2:
                    _a.sent();
                    return [4 /*yield*/, writeCpLog(__assign(__assign({}, existing), payload), 'CP Merged', "Channel partner updated: ".concat(payload.name), payload.notes || '')];
                case 3:
                    _a.sent();
                    return [3 /*break*/, 7];
                case 4: return [4 /*yield*/, (0, channelPartners_1.createChannelPartner)(payload)];
                case 5:
                    _a.sent();
                    return [4 /*yield*/, writeCpLog(payload, 'CP Transferred', "New channel partner added: ".concat(payload.name), payload.city)];
                case 6:
                    _a.sent();
                    _a.label = 7;
                case 7: return [4 /*yield*/, load()];
                case 8:
                    _a.sent();
                    return [4 /*yield*/, loadOverview()];
                case 9:
                    _a.sent();
                    setShowModal(false);
                    return [3 /*break*/, 11];
                case 10:
                    setSaving(false);
                    return [7 /*endfinally*/];
                case 11: return [2 /*return*/];
            }
        });
    }); };
    var handleDelete = function (id) { return __awaiter(_this, void 0, void 0, function () {
        var partner;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    partner = partners.find(function (p) { return p.id === id; });
                    return [4 /*yield*/, (0, channelPartners_1.deleteChannelPartner)(id)];
                case 1:
                    _a.sent();
                    if (!partner) return [3 /*break*/, 3];
                    return [4 /*yield*/, writeCpLog(partner, 'CP Transferred', "Channel partner removed: ".concat(partner.name), partner.city)];
                case 2:
                    _a.sent();
                    _a.label = 3;
                case 3:
                    setDeleteId(null);
                    return [4 /*yield*/, load()];
                case 4:
                    _a.sent();
                    return [4 /*yield*/, loadOverview()];
                case 5:
                    _a.sent();
                    return [2 /*return*/];
            }
        });
    }); };
    var handleToggleStatus = function (id, currentStatus) { return __awaiter(_this, void 0, void 0, function () {
        var newStatus, partner, err_3;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    newStatus = currentStatus === 'Active' ? 'Inactive' : 'Active';
                    partner = partners.find(function (p) { return p.id === id; });
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 7, , 8]);
                    return [4 /*yield*/, (0, channelPartners_1.updateChannelPartner)(id, { status: newStatus })];
                case 2:
                    _a.sent();
                    if (!partner) return [3 /*break*/, 4];
                    return [4 /*yield*/, writeCpLog(__assign(__assign({}, partner), { status: newStatus }), 'CP Transferred', "Partner status changed to ".concat(newStatus, ": ").concat(partner.name), partner.city)];
                case 3:
                    _a.sent();
                    _a.label = 4;
                case 4: return [4 /*yield*/, load()];
                case 5:
                    _a.sent();
                    return [4 /*yield*/, loadOverview()];
                case 6:
                    _a.sent();
                    return [3 /*break*/, 8];
                case 7:
                    err_3 = _a.sent();
                    console.error('Failed to update status:', err_3);
                    return [3 /*break*/, 8];
                case 8: return [2 /*return*/];
            }
        });
    }); };
    var filteredCpLeads = cpLeads.filter(function (l) {
        var q = searchTerm.trim().toLowerCase();
        if (!q)
            return true;
        return [l.name, l.phone, l.referredBy, l.status, l.project].some(function (v) { return v.toLowerCase().includes(q); });
    });
    return (react_1.default.createElement("div", { className: "bg-white rounded-lg shadow-sm border border-gray-100" },
        fetchError && (react_1.default.createElement("div", { className: "m-4 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700" }, fetchError)),
        react_1.default.createElement("div", { className: "p-4 border-b border-gray-200" },
            react_1.default.createElement("div", { className: "flex items-center justify-between gap-4 flex-wrap" },
                react_1.default.createElement("div", null,
                    react_1.default.createElement("h2", { className: "text-lg font-semibold text-gray-800" }, "Channel Partners"),
                    react_1.default.createElement("p", { className: "text-xs text-gray-500" },
                        filtered.length,
                        " of ",
                        partners.length,
                        " partners")),
                react_1.default.createElement("div", { className: "flex items-center gap-3" },
                    react_1.default.createElement("a", { href: "/channel-partners/login", target: "_blank", rel: "noreferrer", className: "px-3 py-2 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50" }, "Partner portal"),
                    react_1.default.createElement(ShareFormButton_1.default, { formId: "channel-partner-form" }),
                    react_1.default.createElement("button", { onClick: openAdd, className: "px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700" }, "Add Partner"),
                    react_1.default.createElement("div", { className: "relative" },
                        react_1.default.createElement("input", { type: "text", placeholder: "Search name, phone, city...", value: searchTerm, onChange: function (e) { return setSearchTerm(e.target.value); }, className: "border border-gray-300 rounded-lg pl-10 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-72" }),
                        react_1.default.createElement("svg", { className: "w-5 h-5 text-gray-400 absolute left-3 top-2.5", fill: "none", stroke: "currentColor", viewBox: "0 0 24 24" },
                            react_1.default.createElement("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" })))))),
        react_1.default.createElement("div", { className: "mt-4 flex flex-wrap gap-2 px-4 pb-3" },
            react_1.default.createElement("button", { type: "button", onClick: function () { return setView('partners'); }, className: "rounded-lg px-4 py-2 text-sm font-medium ".concat(view === 'partners' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700') }, "Manage partners"),
            react_1.default.createElement("button", { type: "button", onClick: function () { return setView('leads'); }, className: "rounded-lg px-4 py-2 text-sm font-medium ".concat(view === 'leads' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700') },
                "Referred leads (",
                overviewLoading ? '…' : overviewTotals.cpLeads,
                ")")),
        react_1.default.createElement("div", { className: "px-4 pb-4 grid grid-cols-2 md:grid-cols-4 gap-3" }, [{ label: 'Partners', value: partners.length }, { label: 'CP leads', value: overviewLoading ? '…' : overviewTotals.cpLeads }, { label: 'Calls', value: overviewLoading ? '…' : overviewTotals.calls }, { label: 'Follow-ups', value: overviewLoading ? '…' : overviewTotals.followups }].map(function (c) { return (react_1.default.createElement("div", { key: c.label, className: "rounded-lg border border-blue-100 bg-blue-50/50 px-3 py-2" },
            react_1.default.createElement("p", { className: "text-xs text-gray-500" }, c.label),
            react_1.default.createElement("p", { className: "text-lg font-bold" }, c.value))); })),
        react_1.default.createElement("p", { className: "px-4 pb-3 text-xs text-gray-500" }, "Firebase: referredBy must match partner name exactly."),
        view === 'leads' && (react_1.default.createElement("div", { className: "overflow-x-auto px-4 pb-4" },
            react_1.default.createElement("table", { className: "w-full border-collapse border border-gray-200 text-sm" },
                react_1.default.createElement("thead", null,
                    react_1.default.createElement("tr", { className: "bg-gray-50 text-gray-500" },
                        react_1.default.createElement("th", { className: "p-3 border" }, "Lead"),
                        react_1.default.createElement("th", { className: "p-3 border" }, "Phone"),
                        react_1.default.createElement("th", { className: "p-3 border" }, "Status"),
                        react_1.default.createElement("th", { className: "p-3 border" }, "Referred by"),
                        react_1.default.createElement("th", { className: "p-3 border" }, "Project"))),
                react_1.default.createElement("tbody", null,
                    filteredCpLeads.map(function (l) { return (react_1.default.createElement("tr", { key: l.id },
                        react_1.default.createElement("td", { className: "p-3 border font-medium" }, l.name),
                        react_1.default.createElement("td", { className: "p-3 border" }, l.phone || '—'),
                        react_1.default.createElement("td", { className: "p-3 border" }, l.status),
                        react_1.default.createElement("td", { className: "p-3 border" }, l.referredBy || '—'),
                        react_1.default.createElement("td", { className: "p-3 border" }, l.project || '—'))); }),
                    !overviewLoading && filteredCpLeads.length === 0 && (react_1.default.createElement("tr", null,
                        react_1.default.createElement("td", { colSpan: 5, className: "p-8 text-center text-gray-500" }, "No CP leads \u2014 referredBy must match partner name exactly."))))))),
        view === 'partners' && (react_1.default.createElement("div", { className: "overflow-x-auto" },
            react_1.default.createElement("table", { className: "w-full min-w-[1100px] border-collapse border border-gray-200" },
                react_1.default.createElement("thead", null,
                    react_1.default.createElement("tr", { className: "text-left text-sm text-gray-500 bg-gray-50" },
                        react_1.default.createElement("th", { className: "p-3 font-medium border border-gray-200" }, "#"),
                        react_1.default.createElement("th", { className: "p-3 font-medium border border-gray-200" }, "Image"),
                        react_1.default.createElement("th", { className: "p-3 font-medium border border-gray-200" }, "Name"),
                        react_1.default.createElement("th", { className: "p-3 font-medium border border-gray-200" }, "Leads"),
                        react_1.default.createElement("th", { className: "p-3 font-medium border border-gray-200" }, "Converted"),
                        react_1.default.createElement("th", { className: "p-3 font-medium border border-gray-200" }, "Phone"),
                        react_1.default.createElement("th", { className: "p-3 font-medium border border-gray-200" }, "Alternate Phone"),
                        react_1.default.createElement("th", { className: "p-3 font-medium border border-gray-200" }, "Email"),
                        react_1.default.createElement("th", { className: "p-3 font-medium border border-gray-200" }, "Company"),
                        react_1.default.createElement("th", { className: "p-3 font-medium border border-gray-200" }, "RERA Number"),
                        react_1.default.createElement("th", { className: "p-3 font-medium border border-gray-200" }, "Aadhaar Number"),
                        react_1.default.createElement("th", { className: "p-3 font-medium border border-gray-200" }, "PAN Number"),
                        react_1.default.createElement("th", { className: "p-3 font-medium border border-gray-200" }, "City"),
                        react_1.default.createElement("th", { className: "p-3 font-medium border border-gray-200" }, "Area"),
                        react_1.default.createElement("th", { className: "p-3 font-medium border border-gray-200" }, "Experience"),
                        react_1.default.createElement("th", { className: "p-3 font-medium border border-gray-200" }, "Status"),
                        react_1.default.createElement("th", { className: "p-3 font-medium border border-gray-200" }, "Action"))),
                react_1.default.createElement("tbody", null,
                    filtered.map(function (partner, index) { return (react_1.default.createElement("tr", { key: partner.id, className: "text-sm hover:bg-blue-50/60 transition-colors" },
                        react_1.default.createElement("td", { className: "p-3 text-gray-600 border border-gray-200" }, index + 1),
                        react_1.default.createElement("td", { className: "p-3 border border-gray-200" }, partner.profileImageUrl ? (react_1.default.createElement("img", { src: partner.profileImageUrl, alt: partner.name, className: "w-10 h-10 rounded-full object-cover border border-gray-200" })) : (react_1.default.createElement("div", { className: "w-10 h-10 rounded-full bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-500 text-xs font-semibold" }, partner.name.charAt(0).toUpperCase()))),
                        react_1.default.createElement("td", { className: "p-3 font-medium border border-gray-200" },
                            react_1.default.createElement("button", { type: "button", onClick: function () { return setSelectedPartner(partner); }, className: "text-blue-600 hover:underline", title: "View partner analysis" }, partner.name)),
                        react_1.default.createElement("td", { className: "p-3 text-gray-700 border border-gray-200 text-center" }, getPartnerCounts(partner.name).leads),
                        react_1.default.createElement("td", { className: "p-3 text-gray-700 border border-gray-200 text-center" }, getPartnerCounts(partner.name).converted),
                        react_1.default.createElement("td", { className: "p-3 text-gray-700 border border-gray-200" }, partner.phone),
                        react_1.default.createElement("td", { className: "p-3 text-gray-700 border border-gray-200" }, partner.alternatePhone || '—'),
                        react_1.default.createElement("td", { className: "p-3 text-gray-700 border border-gray-200" }, partner.email || '—'),
                        react_1.default.createElement("td", { className: "p-3 text-gray-700 border border-gray-200" }, partner.companyName || '—'),
                        react_1.default.createElement("td", { className: "p-3 text-gray-700 border border-gray-200" }, partner.reraNumber || '—'),
                        react_1.default.createElement("td", { className: "p-3 text-gray-700 border border-gray-200" }, partner.aadhaarNumber || '—'),
                        react_1.default.createElement("td", { className: "p-3 text-gray-700 border border-gray-200" }, partner.panNumber || '—'),
                        react_1.default.createElement("td", { className: "p-3 text-gray-700 border border-gray-200" }, partner.city),
                        react_1.default.createElement("td", { className: "p-3 text-gray-700 border border-gray-200" }, partner.area || '—'),
                        react_1.default.createElement("td", { className: "p-3 text-gray-700 border border-gray-200" }, partner.experience),
                        react_1.default.createElement("td", { className: "p-3 border border-gray-200" },
                            react_1.default.createElement("div", { className: "flex items-center gap-2" },
                                react_1.default.createElement("button", { onClick: function () { return handleToggleStatus(partner.id, partner.status); }, className: "relative inline-flex h-6 w-11 items-center rounded-full transition-colors ".concat(partner.status === 'Active' ? 'bg-green-500' : 'bg-gray-300'), title: "Click to ".concat(partner.status === 'Active' ? 'deactivate' : 'activate') },
                                    react_1.default.createElement("span", { className: "inline-block h-5 w-5 transform rounded-full bg-white transition-transform ".concat(partner.status === 'Active' ? 'translate-x-5' : 'translate-x-0.5') })),
                                react_1.default.createElement("span", { className: "text-xs font-medium ".concat(partner.status === 'Active' ? 'text-green-600' : 'text-gray-600') }, partner.status === 'Active' ? 'Activate' : 'Deactivate'))),
                        react_1.default.createElement("td", { className: "p-3 border border-gray-200" },
                            react_1.default.createElement("div", { className: "flex items-center gap-1" },
                                react_1.default.createElement("button", { onClick: function () { return openEdit(partner); }, className: "p-1 hover:bg-gray-100 rounded", title: "Edit" },
                                    react_1.default.createElement("svg", { className: "w-4 h-4 text-gray-500", fill: "none", stroke: "currentColor", viewBox: "0 0 24 24" },
                                        react_1.default.createElement("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" }))),
                                react_1.default.createElement("button", { onClick: function () { return setDeleteId(partner.id); }, className: "p-1 hover:bg-red-50 rounded", title: "Delete" },
                                    react_1.default.createElement("svg", { className: "w-4 h-4 text-red-400", fill: "none", stroke: "currentColor", viewBox: "0 0 24 24" },
                                        react_1.default.createElement("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" }))))))); }),
                    filtered.length === 0 && (react_1.default.createElement("tr", null,
                        react_1.default.createElement("td", { colSpan: 17, className: "p-8 text-center text-gray-500" }, "No channel partners found"))))))),
        showModal && (react_1.default.createElement("div", { className: "fixed inset-0 z-50 flex items-center justify-center bg-black/40" },
            react_1.default.createElement("div", { className: "bg-white rounded-xl shadow-xl w-full max-w-lg mx-4 p-6 max-h-[90vh] overflow-y-auto" },
                react_1.default.createElement("h3", { className: "text-lg font-semibold text-gray-800 mb-4" }, editingId ? 'Edit Channel Partner' : 'Add Channel Partner'),
                react_1.default.createElement("div", { className: "space-y-3" },
                    react_1.default.createElement("div", null,
                        react_1.default.createElement("label", { className: "block text-xs font-medium text-gray-600 mb-1" }, "Profile Image"),
                        react_1.default.createElement("div", { className: "flex items-center gap-3" },
                            form.profileImageUrl ? (react_1.default.createElement("img", { src: form.profileImageUrl, alt: "Preview", className: "w-14 h-14 rounded-full object-cover border border-gray-200" })) : (react_1.default.createElement("div", { className: "w-14 h-14 rounded-full bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-400 text-xs" }, "No Image")),
                            react_1.default.createElement("label", { className: "px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 cursor-pointer" },
                                uploadingImage ? 'Uploading...' : 'Upload Image',
                                react_1.default.createElement("input", { type: "file", accept: "image/*", className: "hidden", onChange: function (e) {
                                        var _a;
                                        var file = (_a = e.target.files) === null || _a === void 0 ? void 0 : _a[0];
                                        if (file)
                                            handleImageUpload(file);
                                    } })),
                            form.profileImageUrl && (react_1.default.createElement("button", { type: "button", onClick: function () { return setForm(function (f) { return (__assign(__assign({}, f), { profileImageUrl: '' })); }); }, className: "text-xs text-red-600 hover:underline" }, "Remove")))),
                    react_1.default.createElement("div", null,
                        react_1.default.createElement("label", { className: "block text-xs font-medium text-gray-600 mb-1" }, "Name *"),
                        react_1.default.createElement("input", { value: form.name, onChange: function (e) { return setForm(function (f) { return (__assign(__assign({}, f), { name: e.target.value })); }); }, className: "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500", placeholder: "Full name" })),
                    react_1.default.createElement("div", { className: "grid grid-cols-2 gap-3" },
                        react_1.default.createElement("div", null,
                            react_1.default.createElement("label", { className: "block text-xs font-medium text-gray-600 mb-1" }, "Phone *"),
                            react_1.default.createElement("input", { value: form.phone, onChange: function (e) { return setForm(function (f) { return (__assign(__assign({}, f), { phone: e.target.value })); }); }, className: "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500", placeholder: "Mobile number" })),
                        react_1.default.createElement("div", null,
                            react_1.default.createElement("label", { className: "block text-xs font-medium text-gray-600 mb-1" }, "Alternate Phone"),
                            react_1.default.createElement("input", { value: form.alternatePhone, onChange: function (e) { return setForm(function (f) { return (__assign(__assign({}, f), { alternatePhone: e.target.value })); }); }, className: "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500", placeholder: "Alternate number" }))),
                    react_1.default.createElement("div", null,
                        react_1.default.createElement("label", { className: "block text-xs font-medium text-gray-600 mb-1" }, "Email"),
                        react_1.default.createElement("input", { type: "email", value: form.email, onChange: function (e) { return setForm(function (f) { return (__assign(__assign({}, f), { email: e.target.value })); }); }, className: "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500", placeholder: "Email address" })),
                    react_1.default.createElement("div", null,
                        react_1.default.createElement("label", { className: "block text-xs font-medium text-gray-600 mb-1" }, "Portal password"),
                        react_1.default.createElement("input", { type: "password", value: form.password, onChange: function (e) { return setForm(function (f) { return (__assign(__assign({}, f), { password: e.target.value })); }); }, className: "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500", placeholder: "Partner portal login" })),
                    react_1.default.createElement("div", { className: "grid grid-cols-2 gap-3" },
                        react_1.default.createElement("div", null,
                            react_1.default.createElement("label", { className: "block text-xs font-medium text-gray-600 mb-1" }, "Company Name"),
                            react_1.default.createElement("input", { value: form.companyName, onChange: function (e) { return setForm(function (f) { return (__assign(__assign({}, f), { companyName: e.target.value })); }); }, className: "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500", placeholder: "Company name" })),
                        react_1.default.createElement("div", null,
                            react_1.default.createElement("label", { className: "block text-xs font-medium text-gray-600 mb-1" }, "RERA Number"),
                            react_1.default.createElement("input", { value: form.reraNumber, onChange: function (e) { return setForm(function (f) { return (__assign(__assign({}, f), { reraNumber: e.target.value })); }); }, className: "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500", placeholder: "RERA registration" }))),
                    react_1.default.createElement("div", { className: "grid grid-cols-2 gap-3" },
                        react_1.default.createElement("div", null,
                            react_1.default.createElement("label", { className: "block text-xs font-medium text-gray-600 mb-1" }, "Aadhaar Number"),
                            react_1.default.createElement("input", { value: form.aadhaarNumber, onChange: function (e) { return setForm(function (f) { return (__assign(__assign({}, f), { aadhaarNumber: e.target.value })); }); }, className: "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500", placeholder: "12-digit Aadhaar number" })),
                        react_1.default.createElement("div", null,
                            react_1.default.createElement("label", { className: "block text-xs font-medium text-gray-600 mb-1" }, "PAN Number"),
                            react_1.default.createElement("input", { value: form.panNumber, onChange: function (e) { return setForm(function (f) { return (__assign(__assign({}, f), { panNumber: e.target.value.toUpperCase() })); }); }, className: "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 uppercase", placeholder: "ABCDE1234F" }))),
                    react_1.default.createElement("div", { className: "grid grid-cols-2 gap-3" },
                        react_1.default.createElement("div", null,
                            react_1.default.createElement("label", { className: "block text-xs font-medium text-gray-600 mb-1" }, "City *"),
                            react_1.default.createElement("input", { value: form.city, onChange: function (e) { return setForm(function (f) { return (__assign(__assign({}, f), { city: e.target.value })); }); }, className: "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500", placeholder: "City" })),
                        react_1.default.createElement("div", null,
                            react_1.default.createElement("label", { className: "block text-xs font-medium text-gray-600 mb-1" }, "Area"),
                            react_1.default.createElement("input", { value: form.area, onChange: function (e) { return setForm(function (f) { return (__assign(__assign({}, f), { area: e.target.value })); }); }, className: "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500", placeholder: "Area/Location" }))),
                    react_1.default.createElement("div", { className: "grid grid-cols-2 gap-3" },
                        react_1.default.createElement("div", null,
                            react_1.default.createElement("label", { className: "block text-xs font-medium text-gray-600 mb-1" }, "Experience"),
                            react_1.default.createElement("select", { value: form.experience, onChange: function (e) { return setForm(function (f) { return (__assign(__assign({}, f), { experience: e.target.value })); }); }, className: "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" }, ['Less than 1 year', '1–3 years', '3–5 years', '5–10 years', '10+ years'].map(function (exp) { return react_1.default.createElement("option", { key: exp }, exp); }))),
                        react_1.default.createElement("div", null,
                            react_1.default.createElement("label", { className: "block text-xs font-medium text-gray-600 mb-1" }, "Status"),
                            react_1.default.createElement("select", { value: form.status, onChange: function (e) { return setForm(function (f) { return (__assign(__assign({}, f), { status: e.target.value })); }); }, className: "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" }, ['Active', 'Inactive', 'Pending'].map(function (s) { return react_1.default.createElement("option", { key: s }, s); })))),
                    react_1.default.createElement("div", null,
                        react_1.default.createElement("label", { className: "block text-xs font-medium text-gray-600 mb-1" }, "Projects Dealt"),
                        react_1.default.createElement("input", { value: form.projectsDealt, onChange: function (e) { return setForm(function (f) { return (__assign(__assign({}, f), { projectsDealt: e.target.value })); }); }, className: "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500", placeholder: "Projects they have worked with" })),
                    react_1.default.createElement("div", null,
                        react_1.default.createElement("label", { className: "block text-xs font-medium text-gray-600 mb-1" }, "Notes"),
                        react_1.default.createElement("textarea", { value: form.notes, onChange: function (e) { return setForm(function (f) { return (__assign(__assign({}, f), { notes: e.target.value })); }); }, rows: 2, className: "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500", placeholder: "Additional notes..." }))),
                react_1.default.createElement("div", { className: "flex justify-end gap-3 mt-5" },
                    react_1.default.createElement("button", { onClick: function () { return setShowModal(false); }, className: "px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50" }, "Cancel"),
                    react_1.default.createElement("button", { onClick: handleSave, disabled: saving || !form.name.trim() || !form.phone.trim() || !form.city.trim(), className: "px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50" }, saving ? 'Saving…' : editingId ? 'Update' : 'Add Partner'))))),
        deleteId && (react_1.default.createElement("div", { className: "fixed inset-0 z-50 flex items-center justify-center bg-black/40" },
            react_1.default.createElement("div", { className: "bg-white rounded-xl shadow-xl w-full max-w-sm mx-4 p-6" },
                react_1.default.createElement("h3", { className: "text-lg font-semibold text-gray-800 mb-2" }, "Delete Channel Partner?"),
                react_1.default.createElement("p", { className: "text-sm text-gray-500 mb-6" }, "This action cannot be undone."),
                react_1.default.createElement("div", { className: "flex justify-end gap-3" },
                    react_1.default.createElement("button", { onClick: function () { return setDeleteId(null); }, className: "px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50" }, "Cancel"),
                    react_1.default.createElement("button", { onClick: function () { return handleDelete(deleteId); }, className: "px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700" }, "Delete"))))),
        selectedPartner && (react_1.default.createElement("div", { className: "fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" },
            react_1.default.createElement("div", { className: "bg-white rounded-xl shadow-xl w-full max-w-4xl max-h-[90vh] overflow-y-auto" },
                react_1.default.createElement("div", { className: "sticky top-0 bg-white border-b border-gray-100 px-6 py-4 flex items-center justify-between" },
                    react_1.default.createElement("h3", { className: "text-lg font-semibold text-gray-800" }, "Channel Partner Analysis"),
                    react_1.default.createElement("button", { onClick: function () { return setSelectedPartner(null); }, className: "p-2 rounded-lg hover:bg-gray-100 text-gray-500" },
                        react_1.default.createElement("svg", { className: "w-5 h-5", fill: "none", stroke: "currentColor", viewBox: "0 0 24 24" },
                            react_1.default.createElement("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M6 18L18 6M6 6l12 12" })))),
                react_1.default.createElement("div", { className: "p-6 space-y-6" },
                    react_1.default.createElement("div", { className: "flex items-center gap-4" },
                        selectedPartner.profileImageUrl ? (react_1.default.createElement("img", { src: selectedPartner.profileImageUrl, alt: selectedPartner.name, className: "w-20 h-20 rounded-full object-cover border border-gray-200" })) : (react_1.default.createElement("div", { className: "w-20 h-20 rounded-full bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-500 text-2xl font-semibold" }, selectedPartner.name.charAt(0).toUpperCase())),
                        react_1.default.createElement("div", null,
                            react_1.default.createElement("p", { className: "text-xl font-semibold text-gray-900" }, selectedPartner.name),
                            react_1.default.createElement("p", { className: "text-sm text-gray-500" }, selectedPartner.companyName || 'No company added'),
                            react_1.default.createElement("span", { className: "inline-flex mt-2 px-2 py-1 rounded-full text-xs font-medium ".concat(statusColor(selectedPartner.status)) }, selectedPartner.status))),
                    partnerStats && (react_1.default.createElement("div", { className: "rounded-lg border border-blue-100 bg-blue-50/40 p-4 space-y-3" },
                        react_1.default.createElement("h4", { className: "text-sm font-semibold text-gray-800" }, "Partner scorecard (last 90 days)"),
                        react_1.default.createElement("div", { className: "grid grid-cols-2 md:grid-cols-4 gap-3 text-sm" },
                            react_1.default.createElement("div", null,
                                react_1.default.createElement("p", { className: "text-gray-500" }, "Leads referred"),
                                react_1.default.createElement("p", { className: "text-lg font-semibold" }, partnerStats.leadsReferred)),
                            react_1.default.createElement("div", null,
                                react_1.default.createElement("p", { className: "text-gray-500" }, "Leads booked"),
                                react_1.default.createElement("p", { className: "text-lg font-semibold" }, partnerStats.leadsBooked)),
                            react_1.default.createElement("div", null,
                                react_1.default.createElement("p", { className: "text-gray-500" }, "Bookings"),
                                react_1.default.createElement("p", { className: "text-lg font-semibold" }, partnerStats.bookingsCount)),
                            react_1.default.createElement("div", null,
                                react_1.default.createElement("p", { className: "text-gray-500" }, "Booking value"),
                                react_1.default.createElement("p", { className: "text-lg font-semibold" },
                                    "\u20B9",
                                    partnerStats.bookingValue.toLocaleString('en-IN')))),
                        partnerStats.projects.length > 0 && (react_1.default.createElement("div", null,
                            react_1.default.createElement("p", { className: "text-xs text-gray-500 mb-1" }, "Projects from referred leads"),
                            react_1.default.createElement("div", { className: "flex flex-wrap gap-2" }, partnerStats.projects.slice(0, 6).map(function (p) { return (react_1.default.createElement("span", { key: p.name, className: "text-xs bg-white border border-gray-200 rounded px-2 py-1" },
                                p.name,
                                " (",
                                p.count,
                                ")")); })))))),
                    react_1.default.createElement("div", { className: "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-sm" },
                        react_1.default.createElement("div", { className: "rounded-lg border border-gray-100 p-3" },
                            react_1.default.createElement("p", { className: "text-gray-500" }, "Phone"),
                            react_1.default.createElement("p", { className: "font-medium text-gray-900" }, selectedPartner.phone || '—')),
                        react_1.default.createElement("div", { className: "rounded-lg border border-gray-100 p-3" },
                            react_1.default.createElement("p", { className: "text-gray-500" }, "Alternate Phone"),
                            react_1.default.createElement("p", { className: "font-medium text-gray-900" }, selectedPartner.alternatePhone || '—')),
                        react_1.default.createElement("div", { className: "rounded-lg border border-gray-100 p-3" },
                            react_1.default.createElement("p", { className: "text-gray-500" }, "Email"),
                            react_1.default.createElement("p", { className: "font-medium text-gray-900 break-all" }, selectedPartner.email || '—')),
                        react_1.default.createElement("div", { className: "rounded-lg border border-gray-100 p-3" },
                            react_1.default.createElement("p", { className: "text-gray-500" }, "RERA Number"),
                            react_1.default.createElement("p", { className: "font-medium text-gray-900" }, selectedPartner.reraNumber || '—')),
                        react_1.default.createElement("div", { className: "rounded-lg border border-gray-100 p-3" },
                            react_1.default.createElement("p", { className: "text-gray-500" }, "Aadhaar Number"),
                            react_1.default.createElement("p", { className: "font-medium text-gray-900" }, selectedPartner.aadhaarNumber || '—')),
                        react_1.default.createElement("div", { className: "rounded-lg border border-gray-100 p-3" },
                            react_1.default.createElement("p", { className: "text-gray-500" }, "PAN Number"),
                            react_1.default.createElement("p", { className: "font-medium text-gray-900" }, selectedPartner.panNumber || '—')),
                        react_1.default.createElement("div", { className: "rounded-lg border border-gray-100 p-3" },
                            react_1.default.createElement("p", { className: "text-gray-500" }, "City"),
                            react_1.default.createElement("p", { className: "font-medium text-gray-900" }, selectedPartner.city || '—')),
                        react_1.default.createElement("div", { className: "rounded-lg border border-gray-100 p-3" },
                            react_1.default.createElement("p", { className: "text-gray-500" }, "Area"),
                            react_1.default.createElement("p", { className: "font-medium text-gray-900" }, selectedPartner.area || '—')),
                        react_1.default.createElement("div", { className: "rounded-lg border border-gray-100 p-3" },
                            react_1.default.createElement("p", { className: "text-gray-500" }, "Experience"),
                            react_1.default.createElement("p", { className: "font-medium text-gray-900" }, selectedPartner.experience || '—')),
                        react_1.default.createElement("div", { className: "rounded-lg border border-gray-100 p-3" },
                            react_1.default.createElement("p", { className: "text-gray-500" }, "Projects Dealt"),
                            react_1.default.createElement("p", { className: "font-medium text-gray-900" }, selectedPartner.projectsDealt || '—')),
                        react_1.default.createElement("div", { className: "rounded-lg border border-gray-100 p-3" },
                            react_1.default.createElement("p", { className: "text-gray-500" }, "Created On"),
                            react_1.default.createElement("p", { className: "font-medium text-gray-900" }, formatDate(selectedPartner.createdAt))),
                        react_1.default.createElement("div", { className: "rounded-lg border border-gray-100 p-3" },
                            react_1.default.createElement("p", { className: "text-gray-500" }, "Partner ID"),
                            react_1.default.createElement("p", { className: "font-medium text-gray-900 break-all" }, selectedPartner.id))),
                    react_1.default.createElement("div", { className: "rounded-lg border border-gray-100 p-4" },
                        react_1.default.createElement("p", { className: "text-sm text-gray-500 mb-1" }, "Notes / Remarks"),
                        react_1.default.createElement("p", { className: "text-sm text-gray-800 whitespace-pre-wrap" }, selectedPartner.notes || '—'))))))));
}
