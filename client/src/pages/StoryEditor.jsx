import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import ReactQuill from "react-quill-new";
import "react-quill-new/dist/quill.snow.css";
import { ArrowLeft, Save, Globe, EyeOff, Users, Tag, X, FileX } from "lucide-react";
import toast from "react-hot-toast";
import { useTranslation } from "react-i18next";
import { storiesAPI, countriesAPI, usersAPI } from "../utils/api";
import { useAuth } from "../contexts/AuthContext";
import useDebouncedValue from "../utils/useDebouncedValue";
import Skeleton from "../components/Skeleton";
import ErrorDisplay from "../components/ErrorDisplay";
import { localizeName } from "../utils/format";
import { sameUser } from "../utils/sameUser";

const EMPTY = { title: "", content: "", excerpt: "", tags: [], visibility: "public" };

const VISIBILITY_OPTIONS = [
    { value: "public", Icon: Globe },
    { value: "friends", Icon: Users },
    { value: "private", Icon: EyeOff },
];

const QUILL_MODULES = {
    toolbar: [[{ header: [1, 2, 3, false] }], ["bold", "italic", "underline", "strike"], [{ list: "ordered" }, { list: "bullet" }], [{ color: [] }, { background: [] }], ["link", "image"], ["clean"]],
};

/** True when the editor holds no text (Quill leaves "<p><br></p>" behind). */
const isBlank = (html) => !html.replace(/<(?!img)[^>]*>/g, "").replace(/&nbsp;/g, " ").trim() && !/<img/i.test(html);

const labelClass = "block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2";

/** The form shared by "write a story" and "edit story". `story` is the saved story when editing. */
const StoryForm = ({ story }) => {
    const { user } = useAuth();
    const { t } = useTranslation();
    // Quill's drop-downs (text style and colours) come without names: give them ours.
    const editorBox = useRef(null);
    useEffect(() => {
        const names = { 'ql-header': t('createStory.toolbarHeading'), 'ql-color': t('createStory.toolbarColor'), 'ql-background': t('createStory.toolbarBackground') };
        for (const [picker, name] of Object.entries(names)) {
            editorBox.current?.querySelector(`.${picker} .ql-picker-label`)?.setAttribute('aria-label', name);
        }
    });
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const isEdit = Boolean(story);

    const [form, setForm] = useState(() =>
        story
            ? {
                  title: story.title || "",
                  content: story.content || "",
                  // A summary made from the text is shown blank, so it keeps following the text.
                  excerpt: story.excerptIsAuto ? "" : story.excerpt || "",
                  tags: story.tags || [],
                  visibility: story.visibility || "public",
              }
            : EMPTY
    );
    const [country, setCountry] = useState(story?.country || null);
    const [tagInput, setTagInput] = useState("");
    const [countrySearch, setCountrySearch] = useState("");
    const query = useDebouncedValue(countrySearch.trim(), 250);
    const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

    const { data: visited = [] } = useQuery({
        queryKey: ["visited-countries"],
        queryFn: () => usersAPI.getVisitedCountries().then((r) => r.data),
        enabled: !!user,
    });
    const { data: searchResults = [] } = useQuery({
        queryKey: ["countries-search", query],
        queryFn: () => countriesAPI.search(query, 10).then((r) => r.data.countries),
        enabled: query.length > 0,
    });

    const save = useMutation({
        mutationFn: (data) => (isEdit ? storiesAPI.update(story._id, data) : storiesAPI.create(data)).then((r) => r.data),
        onSuccess: (saved) => {
            toast.success(t(isEdit ? "createStory.updated" : "createStory.created"));
            if (isEdit) queryClient.setQueryData(["story", saved._id], saved);
            queryClient.invalidateQueries({ queryKey: ["stories"] });
            navigate(`/stories/${saved._id}`);
        },
        onError: (error) => toast.error(error.response?.data?.message || t(isEdit ? "createStory.updateError" : "createStory.error")),
    });

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!form.title.trim()) return toast.error(t("createStory.validationTitleRequired"));
        if (isBlank(form.content)) return toast.error(t("createStory.validationContentRequired"));
        if (!country) return toast.error(t("createStory.validationCountryRequired"));
        // A blank summary is written by the server from the story's text.
        save.mutate({ ...form, title: form.title.trim(), excerpt: form.excerpt.trim(), countryId: country._id });
    };

    const addTag = () => {
        const tag = tagInput.trim();
        if (tag && !form.tags.includes(tag) && form.tags.length < 20) setForm((f) => ({ ...f, tags: [...f.tags, tag] }));
        setTagInput("");
    };

    const backTo = isEdit ? `/stories/${story._id}` : "/stories";

    return (
        <div className="max-w-4xl mx-auto space-y-6">
            <div>
                <Link to={backTo} className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white">
                    <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
                    <span>{isEdit ? t("createStory.backToStory") : t("storyDetail.backToStories")}</span>
                </Link>
                <h1 className="mt-4 mb-3 text-4xl text-gray-900 sm:text-5xl dark:text-white">{t(isEdit ? "createStory.editTitle" : "createStory.title")}</h1>
                {!isEdit && <p className="text-lg text-gray-600 dark:text-gray-400">{t("createStory.description")}</p>}
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
                <div className="card">
                    <label htmlFor="story-title" className={labelClass}>{t("createStory.titleLabel")}</label>
                    <input id="story-title" type="text" required value={form.title} onChange={set("title")} placeholder={t("createStory.titlePlaceholder")} className="input-field text-xl font-semibold" maxLength={200} />
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{t("createStory.charCount", { count: form.title.length })}</p>
                </div>

                <div className="card">
                    <p className={labelClass} id="story-country-label">{t("createStory.countryLabel")}</p>

                    {country && (
                        <div className="mb-4 flex items-center gap-3 rounded-xl bg-primary-50 px-4 py-3 dark:bg-primary-900/20">
                            <img src={country.flag} alt="" className="h-5 w-8 rounded-xs object-cover ring-1 ring-gray-900/10" />
                            <span className="flex-1 font-medium text-primary-800 dark:text-primary-200">{localizeName(country.name)}</span>
                            <button type="button" onClick={() => setCountry(null)} aria-label={t("createStory.clearCountry")} className="rounded-md p-1 text-primary-700 hover:bg-primary-100 dark:text-primary-300 dark:hover:bg-primary-900/40">
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                    )}

                    {visited.length > 0 && (
                        <div className="mb-4">
                            <p className="text-sm text-gray-600 dark:text-gray-400 mb-2">{t("createStory.quickSelect")}</p>
                            <div className="flex flex-wrap gap-2">
                                {visited.map((visit) => (
                                    <button
                                        key={visit._id}
                                        type="button"
                                        onClick={() => setCountry(visit.country)}
                                        aria-pressed={country?._id === visit.country._id}
                                        className={`flex items-center gap-2 px-3 py-2 rounded-lg border transition-colors ${country?._id === visit.country._id ? "bg-primary-100 dark:bg-primary-900/30 border-primary-500 text-primary-700 dark:text-primary-300" : "bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-600 hover:border-primary-400"}`}
                                    >
                                        <img src={visit.country.flag} alt="" className="w-5 h-4 object-cover rounded-sm" />
                                        <span className="text-sm font-medium">{localizeName(visit.country.name)}</span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    <div className="relative">
                        <input
                            type="search"
                            value={countrySearch}
                            onChange={(e) => setCountrySearch(e.target.value)}
                            placeholder={t("createStory.countrySearchPlaceholder")}
                            aria-labelledby="story-country-label"
                            className="input-field"
                        />
                        {query && searchResults.length > 0 && (
                            <div className="absolute z-10 w-full mt-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg dark:shadow-gray-900/50 max-h-60 overflow-y-auto">
                                {searchResults.map((c) => (
                                    <button
                                        key={c._id}
                                        type="button"
                                        onClick={() => {
                                            setCountry(c);
                                            setCountrySearch("");
                                        }}
                                        className="w-full flex items-center gap-3 px-4 py-2 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors text-start"
                                    >
                                        <img src={c.flag} alt="" className="w-6 h-4 object-cover rounded-sm" />
                                        <span>{c.name}</span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                <div className="card">
                    <p className={labelClass}>{t("createStory.contentLabel")}</p>
                    <div ref={editorBox}>
                    <ReactQuill theme="snow" value={form.content} onChange={(content) => setForm((f) => ({ ...f, content }))} modules={QUILL_MODULES} placeholder={t("createStory.contentPlaceholder")} className="bg-white dark:bg-gray-800" style={{ minHeight: "400px" }} />
                    </div>
                </div>

                <div className="card">
                    <label htmlFor="story-excerpt" className={labelClass}>{t("createStory.excerptLabel")}</label>
                    <textarea id="story-excerpt" value={form.excerpt} onChange={set("excerpt")} placeholder={t("createStory.excerptPlaceholder")} className="input-field" rows={3} maxLength={300} />
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{t("createStory.excerptHelper", { count: form.excerpt.length })}</p>
                </div>

                <div className="card">
                    <label htmlFor="story-tag" className={labelClass}>{t("createStory.tagsLabel")}</label>
                    <div className="flex gap-2 mb-3">
                        <input
                            id="story-tag"
                            type="text"
                            value={tagInput}
                            maxLength={40}
                            onChange={(e) => setTagInput(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                    e.preventDefault();
                                    addTag();
                                }
                            }}
                            placeholder={t("createStory.tagsPlaceholder")}
                            className="input-field flex-1"
                        />
                        <button type="button" onClick={addTag} className="btn-outline">
                            <Tag className="h-4 w-4" />
                            <span>{t("createStory.addTag")}</span>
                        </button>
                    </div>
                    {form.tags.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                            {form.tags.map((tag) => (
                                <span key={tag} className="inline-flex items-center gap-1 px-3 py-1 bg-primary-100 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300 rounded-full text-sm">
                                    <span>{tag}</span>
                                    <button type="button" onClick={() => setForm((f) => ({ ...f, tags: f.tags.filter((x) => x !== tag) }))} aria-label={t("createStory.removeTag", { tag })} className="hover:text-primary-900 dark:hover:text-primary-100">
                                        <X className="h-3 w-3" />
                                    </button>
                                </span>
                            ))}
                        </div>
                    )}
                </div>

                <fieldset className="card">
                    <legend className="sr-only">{t("createStory.visibilityLabel")}</legend>
                    <p className={labelClass} aria-hidden="true">{t("createStory.visibilityLabel")}</p>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        {VISIBILITY_OPTIONS.map(({ value, Icon }) => (
                            <button
                                key={value}
                                type="button"
                                aria-pressed={form.visibility === value}
                                onClick={() => setForm((f) => ({ ...f, visibility: value }))}
                                className={`p-4 rounded-lg border-2 transition-all ${form.visibility === value ? "border-primary-500 bg-primary-50 dark:bg-primary-900/20" : "border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600"}`}
                            >
                                <Icon className="h-5 w-5 mx-auto mb-2 text-gray-600 dark:text-gray-400" />
                                <p className="font-medium text-gray-900 dark:text-gray-100">{t(`createStory.${value}`)}</p>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{t(`createStory.${value}Desc`)}</p>
                            </button>
                        ))}
                    </div>
                </fieldset>

                <div className="flex justify-end gap-3">
                    <Link to={backTo} className="btn-secondary">{t("common.cancel")}</Link>
                    <button type="submit" disabled={save.isPending} className="btn-primary">
                        <Save className="h-4 w-4" />
                        <span>{save.isPending ? t("createStory.submitting") : t(isEdit ? "createStory.saveChanges" : "createStory.publish")}</span>
                    </button>
                </div>
            </form>
        </div>
    );
};

/** /stories/create, or /stories/:id/edit for the story's author. */
const StoryEditor = () => {
    const { id } = useParams();
    const { user } = useAuth();
    const { t } = useTranslation();

    const { data: story, isLoading, isError, error, refetch } = useQuery({
        queryKey: ["story", id],
        queryFn: () => storiesAPI.getById(id).then((r) => r.data),
        enabled: Boolean(id),
    });

    if (!id) return <StoryForm />;

    if (isLoading) {
        return (
            <div className="max-w-4xl mx-auto space-y-4">
                <Skeleton variant="title" />
                <Skeleton variant="card" />
            </div>
        );
    }

    const notFound = [400, 404].includes(error?.response?.status);
    if (isError && !notFound) return <ErrorDisplay onRetry={refetch} />;

    // Only the author may edit; anyone else is told the story isn't there to edit.
    if (notFound || !sameUser(story.author, user)) {
        return (
            <div className="max-w-md mx-auto text-center py-16">
                <FileX className="h-12 w-12 mx-auto text-gray-400 mb-4" />
                <h1 className="text-3xl text-gray-900 dark:text-white">{t("createStory.cannotEdit")}</h1>
                <p className="text-gray-600 dark:text-gray-400 mt-2">{t("createStory.cannotEditDesc")}</p>
                <Link to="/stories" className="btn-primary mt-6">{t("storyDetail.backToStories")}</Link>
            </div>
        );
    }

    return <StoryForm key={story._id} story={story} />;
};

export default StoryEditor;
