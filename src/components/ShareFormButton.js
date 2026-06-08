'use client';
"use strict";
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
Object.defineProperty(exports, "__esModule", { value: true });
var react_1 = require("react");
var ShareFormButton = function (_a) {
    var _b = _a.formId, formId = _b === void 0 ? 'lead-form' : _b;
    var _c = (0, react_1.useState)(false), copied = _c[0], setCopied = _c[1];
    var _d = (0, react_1.useState)(false), showModal = _d[0], setShowModal = _d[1];
    var shareLink = "".concat(typeof window !== 'undefined' ? window.location.origin : '', "/share/").concat(formId);
    var handleCopyLink = function () { return __awaiter(void 0, void 0, void 0, function () {
        var err_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    _a.trys.push([0, 2, , 3]);
                    return [4 /*yield*/, navigator.clipboard.writeText(shareLink)];
                case 1:
                    _a.sent();
                    setCopied(true);
                    setTimeout(function () { return setCopied(false); }, 2000);
                    return [3 /*break*/, 3];
                case 2:
                    err_1 = _a.sent();
                    console.error('Failed to copy:', err_1);
                    return [3 /*break*/, 3];
                case 3: return [2 /*return*/];
            }
        });
    }); };
    var handleShare = function () { return __awaiter(void 0, void 0, void 0, function () {
        var err_2;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!(typeof navigator !== 'undefined' && 'share' in navigator)) return [3 /*break*/, 4];
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, navigator.share({
                            title: 'Join Our Team',
                            text: 'Fill out this form to get started with us',
                            url: shareLink,
                        })];
                case 2:
                    _a.sent();
                    return [3 /*break*/, 4];
                case 3:
                    err_2 = _a.sent();
                    console.error('Error sharing:', err_2);
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    }); };
    return (react_1.default.createElement(react_1.default.Fragment, null,
        react_1.default.createElement("button", { onClick: function () { return setShowModal(true); }, className: "inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700 text-white font-medium rounded-lg transition-all shadow-md hover:shadow-lg" },
            react_1.default.createElement("svg", { className: "w-5 h-5", fill: "none", stroke: "currentColor", viewBox: "0 0 24 24" },
                react_1.default.createElement("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M8.684 13.342C9.589 12.938 10 12.049 10 11V5c0-.595-.504-1.06-1.068-1.06a2.147 2.147 0 00-2.104 2.102c0 .786.684 1.312 1.39 1.435a4.251 4.251 0 01-1.297 8.055a4 4 0 01-.707-7.555M12 14l4-6M12 14l-4-6m9-3a9 9 0 11-18 0 9 9 0 0118 0z" })),
            "Share Form Link"),
        showModal && (react_1.default.createElement("div", { className: "fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" },
            react_1.default.createElement("div", { className: "bg-white rounded-2xl shadow-2xl max-w-md w-full p-8 space-y-6" },
                react_1.default.createElement("div", null,
                    react_1.default.createElement("h2", { className: "text-2xl font-bold text-gray-900 mb-2" }, "Share Form Link"),
                    react_1.default.createElement("p", { className: "text-gray-600" }, "Share this link with others to let them fill out the form")),
                react_1.default.createElement("div", { className: "bg-gray-50 p-4 rounded-lg border border-gray-200" },
                    react_1.default.createElement("p", { className: "text-xs text-gray-500 uppercase tracking-wide font-semibold mb-2" }, "Form Link"),
                    react_1.default.createElement("div", { className: "flex items-center gap-2" },
                        react_1.default.createElement("input", { type: "text", value: shareLink, readOnly: true, className: "flex-1 px-3 py-2 bg-white border border-gray-300 rounded text-sm font-mono text-gray-700 focus:outline-none" }),
                        react_1.default.createElement("button", { onClick: handleCopyLink, className: "px-4 py-2 rounded font-medium transition-all ".concat(copied
                                ? 'bg-green-100 text-green-700'
                                : 'bg-blue-100 text-blue-700 hover:bg-blue-200') }, copied ? '✓ Copied' : 'Copy'))),
                react_1.default.createElement("div", { className: "space-y-3" },
                    react_1.default.createElement("p", { className: "text-sm font-semibold text-gray-700" }, "Share via:"),
                    react_1.default.createElement("div", { className: "grid grid-cols-2 gap-3" },
                        react_1.default.createElement("a", { href: "mailto:?subject=Join Our Team&body=Please fill out this form to get started: ".concat(shareLink), className: "flex items-center gap-2 px-4 py-2.5 bg-red-50 hover:bg-red-100 text-red-700 rounded-lg font-medium transition-colors" },
                            react_1.default.createElement("svg", { className: "w-5 h-5", fill: "currentColor", viewBox: "0 0 20 20" },
                                react_1.default.createElement("path", { d: "M2.003 5.884L10 9.882l7.997-3.998A2 2 0 0016 4H4a2 2 0 00-1.997 1.884z" }),
                                react_1.default.createElement("path", { d: "M18 8.118l-8 4-8-4V14a2 2 0 002 2h12a2 2 0 002-2V8.118z" })),
                            "Email"),
                        react_1.default.createElement("a", { href: "https://wa.me/?text=Join Our Team: ".concat(shareLink), target: "_blank", rel: "noopener noreferrer", className: "flex items-center gap-2 px-4 py-2.5 bg-green-50 hover:bg-green-100 text-green-700 rounded-lg font-medium transition-colors" },
                            react_1.default.createElement("svg", { className: "w-5 h-5", fill: "currentColor", viewBox: "0 0 24 24" },
                                react_1.default.createElement("path", { d: "M12.031 6.172c-3.173 0-5.469 1.144-5.469 5.175 0 1.069.645 2.422 1.942 3.29.264 1.964 1.149 4.867 5.527 6.126.955.293 1.682.235 2.191.196 1.861-.079 2.5-.631 2.5-.631l.708 2.906s-.872.57-2.555.938c-4.183.888-8.113-1.645-8.113-8.467 0-4.337 2.769-8.684 8.356-8.684 3.596 0 5.571 2.237 5.571 5.852 0 4.784-2.488 8.977-7.244 8.977-1.422 0-2.845-.469-3.674-1.295l-.169-.203-1.852.277c.21 1.238.848 2.216 1.509 2.922 1.327 1.395 3.942 2.806 6.542 2.806 5.277 0 9.519-3.876 9.519-8.98 0-4.718-3.095-8.956-8.322-8.956z" })),
                            "WhatsApp"),
                        react_1.default.createElement("a", { href: "https://www.linkedin.com/sharing/share-offsite/?url=".concat(encodeURIComponent(shareLink)), target: "_blank", rel: "noopener noreferrer", className: "flex items-center gap-2 px-4 py-2.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg font-medium transition-colors" },
                            react_1.default.createElement("svg", { className: "w-5 h-5", fill: "currentColor", viewBox: "0 0 24 24" },
                                react_1.default.createElement("path", { d: "M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" })),
                            "LinkedIn"),
                        typeof navigator !== 'undefined' && 'share' in navigator && (react_1.default.createElement("button", { onClick: handleShare, className: "flex items-center gap-2 px-4 py-2.5 bg-purple-50 hover:bg-purple-100 text-purple-700 rounded-lg font-medium transition-colors" },
                            react_1.default.createElement("svg", { className: "w-5 h-5", fill: "currentColor", viewBox: "0 0 24 24" },
                                react_1.default.createElement("path", { d: "M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.44 9.31 6.77 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.77 0 1.44-.31 2.04-.81l7.12 4.16c-.057.21-.09.43-.09.65 0 1.61 1.31 2.92 2.92 2.92 1.61 0 2.92-1.31 2.92-2.92s-1.31-2.92-2.92-2.92z" })),
                            "Share")))),
                react_1.default.createElement("button", { onClick: function () { return setShowModal(false); }, className: "w-full px-4 py-2.5 border border-gray-300 text-gray-700 font-medium rounded-lg hover:bg-gray-50 transition-colors" }, "Close"))))));
};
exports.default = ShareFormButton;
