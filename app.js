// ============================================================
// DREAMLIFE — APPLICATION PRINCIPALE
// Version Supabase : authentification, profils, publications,
// likes, commentaires, stories, certification et paramètres.
// Compatible avec index.html actuel et dreamlife_backend_setup.sql.
// ============================================================

"use strict";

// ------------------------------------------------------------
// 1. CONFIGURATION ET OUTILS
// ------------------------------------------------------------
const SUPABASE_URL = "https://ewwrdwafbtmzumiymnha.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_vroPworLeiySLFbze8R2Gg_lYTitgsA";
const DREAMLIFE_URL = "https://saphirio-app.github.io/DreamLife/";

if (!window.supabase || typeof window.supabase.createClient !== "function") {
  alert("DreamLife ne peut pas charger Supabase. Vérifie ta connexion puis recharge la page.");
  throw new Error("La bibliothèque Supabase est absente.");
}

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

const $ = id => document.getElementById(id);
const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
}[char]));

function getInitials(name) {
  return String(name || "JD").trim().split(/\s+/).slice(0, 2)
    .map(part => part.charAt(0).toUpperCase()).join("") || "JD";
}

function timeAgo(dateValue) {
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return "Récemment";
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return "À l'instant";
  if (seconds < 3600) return `Il y a ${Math.floor(seconds / 60)} min`;
  if (seconds < 86400) return `Il y a ${Math.floor(seconds / 3600)} h`;
  if (seconds < 604800) return `Il y a ${Math.floor(seconds / 86400)} j`;
  return date.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

function reportError(message, error) {
  console.error(message, error || "");
  alert(`${message}${error?.message ? "\n" + error.message : ""}`);
}

function readLocalJSON(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch (error) {
    console.warn(`Lecture locale impossible : ${key}`, error);
    return fallback;
  }
}

// ------------------------------------------------------------
// 2. ÉTAT DE L'APPLICATION
// ------------------------------------------------------------
const defaultProfile = {
  name: "Joël",
  username: "joel",
  bio: "Bienvenue sur mon profil DreamLife ✨",
  photo: "",
  followers: 0,
  following: 0,
  verified: false
};

let profile = { ...defaultProfile, ...readLocalJSON("dreamlife_profile", {}) };
let currentUser = null;
let posts = [];
let stories = [];
let activePostId = null;
let selectedPhotoFile = null;
let selectedPhotoURL = null;
let signupMode = false;
let profileSettings = {
  visibility: "public",
  notifications: true
};

const postsList = $("postsList");
const storiesList = $("storiesList");
const postInput = $("postInput");
const createPostBtn = $("createPostBtn");
const photoInput = $("photoInput");
const photoPreview = $("photoPreview");
const profileSection = $("profileSection");
const feedSection = $("feedSection");
const storiesSection = $("storiesSection");
const composer = document.querySelector(".composer");

const authSection = $("authSection");
const googleLoginBtn = $("googleLoginBtn");
const emailLoginForm = $("emailLoginForm");
const authEmail = $("authEmail");
const authPassword = $("authPassword");
const authMessage = $("authMessage");
const showSignupBtn = $("showSignupBtn");
const emailLoginBtn = $("emailLoginBtn");

const verificationModal = $("verificationModal");
const verificationForm = $("verificationForm");
const requestVerificationBtn = $("requestVerificationBtn");
const commentsModal = $("commentsModal");
const commentsList = $("commentsList");
const commentInput = $("commentInput");
const sendCommentBtn = $("sendCommentBtn");
const profileSettingsModal = $("profileSettingsModal");

function saveProfileLocally() {
  try {
    localStorage.setItem("dreamlife_profile", JSON.stringify(profile));
  } catch (error) {
    console.warn("Le profil local n'a pas pu être sauvegardé.", error);
  }
}

// ------------------------------------------------------------
// 3. AUTHENTIFICATION GOOGLE ET E-MAIL
// ------------------------------------------------------------
function showAuthMessage(message) {
  if (authMessage) authMessage.textContent = message || "";
}

function showAuthenticatedApp(isConnected) {
  if (authSection) authSection.hidden = isConnected;
  const header = document.querySelector(".topbar");
  const main = $("mainContent");
  const navigation = document.querySelector(".bottom-nav");
  if (header) header.hidden = !isConnected;
  if (main) main.hidden = !isConnected;
  if (navigation) navigation.hidden = !isConnected;
}

googleLoginBtn?.addEventListener("click", async () => {
  googleLoginBtn.disabled = true;
  showAuthMessage("Ouverture de Google...");
  try {
    const { error } = await supabaseClient.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: DREAMLIFE_URL }
    });
    if (error) throw error;
  } catch (error) {
    showAuthMessage("Connexion Google impossible : " + error.message);
    googleLoginBtn.disabled = false;
  }
});

showSignupBtn?.addEventListener("click", () => {
  signupMode = !signupMode;
  if (emailLoginBtn) emailLoginBtn.textContent = signupMode
    ? "Créer mon compte" : "Se connecter";
  if (showSignupBtn) showSignupBtn.textContent = signupMode
    ? "J'ai déjà un compte : me connecter" : "Créer un compte DreamLife";
  showAuthMessage(signupMode
    ? "Renseigne ton adresse e-mail et crée un mot de passe."
    : "");
});

emailLoginForm?.addEventListener("submit", async event => {
  event.preventDefault();
  const email = authEmail?.value.trim() || "";
  const password = authPassword?.value || "";
  if (!email || !password) {
    showAuthMessage("Remplis tous les champs.");
    return;
  }

  if (emailLoginBtn) emailLoginBtn.disabled = true;
  showAuthMessage(signupMode ? "Création du compte..." : "Connexion en cours...");

  try {
    if (signupMode) {
      const { data, error } = await supabaseClient.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: DREAMLIFE_URL }
      });
      if (error) throw error;
      showAuthMessage(data.session
        ? "Compte créé avec succès !"
        : "Compte créé. Consulte ta boîte e-mail pour confirmer ton adresse.");
    } else {
      const { error } = await supabaseClient.auth.signInWithPassword({
        email, password
      });
      if (error) throw error;
    }
  } catch (error) {
    showAuthMessage(error.message || "Une erreur est survenue.");
  } finally {
    if (emailLoginBtn) emailLoginBtn.disabled = false;
  }
});

const logoutBtn = document.createElement("button");
logoutBtn.type = "button";
logoutBtn.className = "auth-logout-btn";
logoutBtn.textContent = "Déconnexion";
logoutBtn.style.marginLeft = "8px";
document.querySelector(".top-actions")?.appendChild(logoutBtn);

logoutBtn.addEventListener("click", async () => {
  if (!confirm("Veux-tu vraiment te déconnecter de DreamLife ?")) return;
  logoutBtn.disabled = true;
  const { error } = await supabaseClient.auth.signOut();
  if (error) reportError("Impossible de se déconnecter.", error);
  logoutBtn.disabled = false;
});

// Style de la page de connexion
const authStyle = document.createElement("style");
authStyle.textContent = `
.auth-section{position:fixed;inset:0;z-index:99999;overflow-y:auto;background:#080b19;color:white;padding:35px 18px;box-sizing:border-box}
.auth-section[hidden]{display:none!important}
.auth-container{width:100%;max-width:430px;margin:30px auto}
.auth-brand{text-align:center;margin-bottom:30px}
.auth-brand .brand-icon{font-size:45px;color:#568cff}
.auth-brand h1{font-size:30px;margin:8px 0}
.auth-brand p,.auth-description,.auth-footer{color:#a8afc5}
.auth-card{background:#11182b;border:1px solid #26314b;border-radius:20px;padding:25px 20px}
.auth-card h2{font-size:23px;margin-top:0}
.auth-card label{display:block;margin:18px 0 8px;color:#dce3f5}
.auth-card input{width:100%;box-sizing:border-box;padding:14px;border-radius:10px;border:1px solid #34415f;background:#0b1020;color:white;outline:none}
.auth-card input:focus{border-color:#568cff}
.google-login-btn,#emailLoginBtn{width:100%;min-height:49px;border:0;border-radius:11px;font-weight:700;cursor:pointer;margin-top:18px}
.google-login-btn{background:white;color:#222;display:flex;align-items:center;justify-content:center;gap:12px}
#emailLoginBtn{background:linear-gradient(110deg,#287cff,#7555ff);color:white}
.auth-divider{display:flex;align-items:center;gap:10px;color:#929bb3;font-size:12px;margin:24px 0}
.auth-divider:before,.auth-divider:after{content:"";flex:1;height:1px;background:#303b55}
.auth-switch-btn{display:block;width:100%;border:0;background:transparent;color:#7fa9ff;padding:18px 5px 5px;font-weight:700;cursor:pointer}
.auth-message{color:#a9c6ff;text-align:center;font-size:13px;line-height:1.5}
.auth-footer{text-align:center;font-size:12px;margin-top:22px}
.auth-logout-btn{border:1px solid #34415f;color:white;background:#18223a;border-radius:9px;padding:8px 12px;cursor:pointer}
`;
document.head.appendChild(authStyle);

// ------------------------------------------------------------
// 4. PROFIL SUPABASE ET PHOTOS
// ------------------------------------------------------------
async function uploadImage(bucket, file) {
  if (!currentUser) throw new Error("Connecte-toi avant d'envoyer une image.");
  if (!file || !file.type.startsWith("image/")) {
    throw new Error("Choisis un fichier image valide.");
  }

  const extension = (file.name.split(".").pop() || "jpg")
    .toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const filePath = `${currentUser.id}/${Date.now()}-${crypto.randomUUID()}.${extension}`;

  const { error } = await supabaseClient.storage.from(bucket).upload(filePath, file, {
    cacheControl: "3600",
    upsert: false,
    contentType: file.type
  });
  if (error) throw error;

  const { data } = supabaseClient.storage.from(bucket).getPublicUrl(filePath);
  return data.publicUrl;
}

async function saveProfileToCloud() {
  if (!currentUser) return;
  const payload = {
    id: currentUser.id,
    username: profile.username,
    full_name: profile.name,
    bio: profile.bio || "",
    avatar_url: profile.photo || null,
    updated_at: new Date().toISOString()
  };
  const { error } = await supabaseClient.from("profiles")
    .upsert(payload, { onConflict: "id" });
  if (error) throw error;
  saveProfileLocally();
}

async function loadProfileFromCloud() {
  if (!currentUser) return;
  const { data, error } = await supabaseClient.from("profiles")
    .select("id,username,full_name,bio,avatar_url")
    .eq("id", currentUser.id).maybeSingle();
  if (error) throw error;

  if (data) {
    profile.name = data.full_name || profile.name;
    profile.username = data.username || profile.username;
    profile.bio = data.bio || "";
    profile.photo = data.avatar_url || "";
  } else {
    const metadata = currentUser.user_metadata || {};
    profile.name = metadata.full_name || metadata.name || profile.name;
    const newProfile = {
      id: currentUser.id,
      username: profile.username || `user_${currentUser.id.slice(0, 8)}`,
      full_name: profile.name,
      bio: profile.bio || "",
      avatar_url: profile.photo || null,
      updated_at: new Date().toISOString()
    };
    const { error: insertError } = await supabaseClient.from("profiles").insert(newProfile);
    if (insertError) throw insertError;
  }

  saveProfileLocally();
  await updateFollowCounts();
  renderProfile();
}

function renderProfile() {
  const name = $("profileName");
  const username = $("profileUsername");
  const bio = $("profileBio");
  const initials = $("profileInitials");
  const photo = $("profilePhoto");

  if (name) name.textContent = profile.name;
  if (username) username.textContent = "@" + profile.username;
  if (bio) bio.textContent = profile.bio || "";

  if (initials) {
    initials.textContent = getInitials(profile.name);
    initials.hidden = Boolean(profile.photo);
  }
  if (photo) {
    if (profile.photo) {
      photo.src = profile.photo;
      photo.hidden = false;
    } else {
      photo.removeAttribute("src");
      photo.hidden = true;
    }
  }

  if ($("profileFollowersCount")) $("profileFollowersCount").textContent = profile.followers || 0;
  if ($("profileFollowingCount")) $("profileFollowingCount").textContent = profile.following || 0;
  if ($("profileVerifiedBadge")) $("profileVerifiedBadge").hidden = !profile.verified;

  const composerAvatar = document.querySelector(".composer-avatar");
  if (composerAvatar) {
    composerAvatar.textContent = getInitials(profile.name);
    composerAvatar.style.backgroundImage = profile.photo ? `url("${profile.photo}")` : "";
    composerAvatar.style.backgroundSize = "cover";
    composerAvatar.style.backgroundPosition = "center";
  }
  renderProfilePosts();
}

function editProfile() {
  const newName = prompt("Quel est ton nom ?", profile.name);
  if (newName === null) return;
  if (!newName.trim()) return alert("Le nom ne peut pas être vide.");

  const newUsername = prompt("Choisis ton nom d'utilisateur (sans @).", profile.username);
  if (newUsername === null) return;
  const cleanUsername = newUsername.trim().replace(/^@+/, "")
    .replace(/\s+/g, "").toLowerCase();
  if (!/^[a-z0-9_.]{3,24}$/.test(cleanUsername)) {
    return alert("Le pseudo doit contenir 3 à 24 caractères : lettres, chiffres, points ou tirets bas.");
  }

  const newBio = prompt("Écris ta biographie :", profile.bio);
  if (newBio === null) return;

  const previous = { ...profile };
  profile.name = newName.trim();
  profile.username = cleanUsername;
  profile.bio = newBio.trim();

  saveProfileToCloud().then(() => {
    renderProfile();
    updateVerificationButton();
    alert("Ton profil a été mis à jour !");
  }).catch(error => {
    profile = previous;
    renderProfile();
    reportError("Impossible d'enregistrer ton profil.", error);
  });
}
$("editProfileBtn")?.addEventListener("click", editProfile);
$("settingsEditProfileBtn")?.addEventListener("click", () => {
  closeSettings();
  editProfile();
});

const profilePhotoInput = document.createElement("input");
profilePhotoInput.type = "file";
profilePhotoInput.accept = "image/*";
profilePhotoInput.hidden = true;
document.body.appendChild(profilePhotoInput);

$("profileAvatar")?.addEventListener("click", () => profilePhotoInput.click());

profilePhotoInput.addEventListener("change", async () => {
  const file = profilePhotoInput.files?.[0];
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) {
    profilePhotoInput.value = "";
    return alert("Choisis une photo de moins de 5 Mo.");
  }
  const previousPhoto = profile.photo;
  try {
    profile.photo = await uploadImage("avatars", file);
    await saveProfileToCloud();
    renderProfile();
    alert("Photo de profil mise à jour !");
  } catch (error) {
    profile.photo = previousPhoto;
    renderProfile();
    reportError("Impossible de mettre à jour la photo de profil.", error);
  } finally {
    profilePhotoInput.value = "";
  }
});

// ------------------------------------------------------------
// 5. STORIES
// ------------------------------------------------------------
function renderStories() {
  if (!storiesList) return;

  const ownStory = `
    <button type="button" class="story-item" id="addStoryBtn">
      <div class="story-avatar" style="background:#3478ff">
        ${escapeHTML(getInitials(profile.name))}
        <span class="story-plus">+</span>
      </div>
      <span>Votre story</span>
    </button>
  `;

  const otherStories = stories.map(story => `
    <button type="button" class="story-item" data-story-id="${escapeHTML(story.id)}">
      <div class="story-avatar" style="background:#8055ff">
        ${escapeHTML(getInitials(story.name))}
      </div>
      <span>${escapeHTML(story.name)}</span>
    </button>
  `).join("");

  storiesList.innerHTML = ownStory + otherStories;
  $("addStoryBtn")?.addEventListener("click", addStory);

  storiesList.querySelectorAll("[data-story-id]").forEach(button => {
    button.addEventListener("click", () => {
      const story = stories.find(item => item.id === button.dataset.storyId);
      if (story?.media_url) window.open(story.media_url, "_blank", "noopener");
    });
  });
}

async function loadStories() {
  const { data, error } = await supabaseClient.from("stories")
    .select("id,user_id,media_url,caption,created_at,expires_at")
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false }).limit(50);
  if (error) throw error;

  const userIds = [...new Set((data || []).map(item => item.user_id))];
  let peopleById = {};
  if (userIds.length) {
    const { data: people, error: peopleError } = await supabaseClient.from("profiles")
      .select("id,full_name,username").in("id", userIds);
    if (peopleError) throw peopleError;
    (people || []).forEach(person => { peopleById[person.id] = person; });
  }

  stories = (data || []).map(item => {
    const person = peopleById[item.user_id] || {};
    return {
      ...item,
      name: person.full_name || person.username || "Utilisateur DreamLife"
    };
  });
  renderStories();
}

async function addStory() {
  if (!currentUser) return alert("Connecte-toi pour publier une story.");
  const picker = document.createElement("input");
  picker.type = "file";
  picker.accept = "image/*";
  picker.addEventListener("change", async () => {
    const file = picker.files?.[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) return alert("La story doit faire moins de 8 Mo.");
    try {
      const media_url = await uploadImage("stories", file);
      const { error } = await supabaseClient.from("stories").insert({
        user_id: currentUser.id,
        media_url,
        caption: ""
      });
      if (error) throw error;
      await loadStories();
      alert("Ta story est publiée pour 24 heures.");
    } catch (error) {
      reportError("Impossible de publier la story.", error);
    }
  });
  picker.click();
}

// ------------------------------------------------------------
// 6. PUBLICATIONS ET FIL D'ACTUALITÉ
// ------------------------------------------------------------
function createPostHTML(post) {
  return `
    <article class="post-card" data-post-id="${escapeHTML(post.id)}">
      <div class="post-header">
        <div class="post-avatar">${escapeHTML(post.initials || "DL")}</div>
        <div class="post-user">
          <strong>${escapeHTML(post.name || "Utilisateur DreamLife")}</strong>
          <span>${escapeHTML(post.time || timeAgo(post.created_at))}</span>
        </div>
        ${post.user_id === currentUser?.id ? `
          <button class="more-btn" data-delete-post="${escapeHTML(post.id)}"
            aria-label="Supprimer ma publication" title="Supprimer">•••</button>
        ` : ""}
      </div>
      ${post.text ? `<p class="post-text">${escapeHTML(post.text)}</p>` : ""}
      ${post.image ? `<img src="${escapeHTML(post.image)}" alt="Photo publiée"
        class="post-image" loading="lazy">` : ""}
      <div class="post-stats">
        <span>💜 ${Number(post.likes) || 0} J'aime</span>
        <span>${Number(post.comments) || 0} commentaires</span>
      </div>
      <div class="post-actions">
        <button class="${post.liked ? "liked" : ""}" data-like="${escapeHTML(post.id)}">
          ${post.liked ? "💜 J'aime" : "♡ J'aime"}
        </button>
        <button data-comment="${escapeHTML(post.id)}">▢ Commenter</button>
        <button data-share="${escapeHTML(post.id)}">↗ Partager</button>
      </div>
    </article>
  `;
}

function renderPosts() {
  if (postsList) {
    postsList.innerHTML = posts.map(createPostHTML).join("") ||
      `<p style="text-align:center;color:#a5a5b0;padding:25px;">
        Aucune publication pour le moment. Sois le premier à partager quelque chose !
      </p>`;
  }
  renderProfilePosts();
}

function renderProfilePosts() {
  const list = $("profilePostsList");
  const count = $("profilePostsCount");
  const ownPosts = posts.filter(post => post.user_id === currentUser?.id);
  if (count) count.textContent = ownPosts.length;
  if (!list) return;
  list.innerHTML = ownPosts.map(createPostHTML).join("") ||
    `<p style="text-align:center;color:#a5a5b0;padding:25px;">
      Tu n'as pas encore publié. Tes publications apparaîtront ici.
    </p>`;
}

async function loadPosts() {
  const { data: rows, error } = await supabaseClient.from("posts")
    .select("id,user_id,content,image_url,created_at")
    .order("created_at", { ascending: false }).limit(100);
  if (error) throw error;

  const userIds = [...new Set((rows || []).map(row => row.user_id))];
  const postIds = (rows || []).map(row => row.id);
  let profilesById = {};
  let likes = [];
  let comments = [];

  if (userIds.length) {
    const { data: people, error: peopleError } = await supabaseClient.from("profiles")
      .select("id,full_name,username,avatar_url").in("id", userIds);
    if (peopleError) throw peopleError;
    (people || []).forEach(person => { profilesById[person.id] = person; });
  }

  if (postIds.length) {
    const [likeResult, commentResult] = await Promise.all([
      supabaseClient.from("post_likes").select("post_id,user_id").in("post_id", postIds),
      supabaseClient.from("comments").select("post_id").in("post_id", postIds)
    ]);
    if (likeResult.error) throw likeResult.error;
    if (commentResult.error) throw commentResult.error;
    likes = likeResult.data || [];
    comments = commentResult.data || [];
  }

  posts = (rows || []).map(row => {
    const person = profilesById[row.user_id] || {};
    return {
      id: row.id,
      user_id: row.user_id,
      name: person.full_name || person.username || "Utilisateur DreamLife",
      initials: getInitials(person.full_name || person.username || "DL"),
      time: timeAgo(row.created_at),
      created_at: row.created_at,
      text: row.content || "",
      image: row.image_url || null,
      likes: likes.filter(item => item.post_id === row.id).length,
      liked: likes.some(item => item.post_id === row.id && item.user_id === currentUser?.id),
      comments: comments.filter(item => item.post_id === row.id).length
    };
  });
  renderPosts();
}

async function createPost() {
  if (!currentUser) return alert("Connecte-toi pour publier.");
  const text = postInput?.value.trim() || "";
  if (!text && !selectedPhotoFile) {
    return alert("Ajoute un texte ou une photo avant de publier.");
  }

  if (createPostBtn) createPostBtn.disabled = true;
  try {
    let image_url = null;
    if (selectedPhotoFile) image_url = await uploadImage("posts", selectedPhotoFile);

    const { error } = await supabaseClient.from("posts").insert({
      user_id: currentUser.id,
      content: text,
      image_url
    });
    if (error) throw error;

    if (postInput) postInput.value = "";
    selectedPhotoFile = null;
    if (selectedPhotoURL) URL.revokeObjectURL(selectedPhotoURL);
    selectedPhotoURL = null;
    if (photoInput) photoInput.value = "";
    if (photoPreview) {
      photoPreview.innerHTML = "";
      photoPreview.hidden = true;
    }

    await loadPosts();
    showPage("home");
    postsList?.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    reportError("La publication n'a pas pu être envoyée.", error);
  } finally {
    if (createPostBtn) createPostBtn.disabled = false;
  }
}

createPostBtn?.addEventListener("click", createPost);
postInput?.addEventListener("keydown", event => {
  if (event.key === "Enter") {
    event.preventDefault();
    createPost();
  }
});

photoInput?.addEventListener("change", () => {
  const file = photoInput.files?.[0];
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    photoInput.value = "";
    return alert("Choisis une image valide.");
  }
  if (file.size > 5 * 1024 * 1024) {
    photoInput.value = "";
    return alert("Choisis une photo de moins de 5 Mo.");
  }

  selectedPhotoFile = file;
  if (selectedPhotoURL) URL.revokeObjectURL(selectedPhotoURL);
  selectedPhotoURL = URL.createObjectURL(file);
  if (photoPreview) {
    photoPreview.hidden = false;
    photoPreview.innerHTML = `<img src="${selectedPhotoURL}" alt="Aperçu de la photo"
      style="width:100%;max-height:250px;object-fit:cover;border-radius:14px;">`;
  }
});

// ------------------------------------------------------------
// 7. LIKES, SUPPRESSION ET PARTAGE
// ------------------------------------------------------------
async function toggleLike(postId) {
  if (!currentUser) return alert("Connecte-toi pour aimer une publication.");
  const post = posts.find(item => item.id === postId);
  if (!post) return;

  try {
    if (post.liked) {
      const { error } = await supabaseClient.from("post_likes")
        .delete().eq("post_id", postId).eq("user_id", currentUser.id);
      if (error) throw error;
    } else {
      const { error } = await supabaseClient.from("post_likes")
        .insert({ post_id: postId, user_id: currentUser.id });
      if (error && error.code !== "23505") throw error;
    }
    await loadPosts();
  } catch (error) {
    reportError("Impossible de mettre à jour le J'aime.", error);
  }
}

async function deletePost(postId) {
  const post = posts.find(item => item.id === postId);
  if (!post || post.user_id !== currentUser?.id) return;
  if (!confirm("Supprimer définitivement cette publication ?")) return;
  const { error } = await supabaseClient.from("posts")
    .delete().eq("id", postId).eq("user_id", currentUser.id);
  if (error) return reportError("Impossible de supprimer la publication.", error);
  await loadPosts();
}

async function sharePost(postId) {
  const post = posts.find(item => item.id === postId);
  if (!post) return;
  const shareText = post.text || "Découvre cette publication sur DreamLife.";
  const url = `${DREAMLIFE_URL}#publication-${postId}`;
  try {
    if (navigator.share) {
      await navigator.share({ title: "DreamLife", text: shareText, url });
    } else {
      await copyToClipboard(`${shareText}\n${url}`);
      alert("Lien de la publication copié !");
    }
  } catch (error) {
    if (error.name !== "AbortError") alert("Le partage n'a pas pu être effectué.");
  }
}

async function copyToClipboard(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const field = document.createElement("textarea");
    field.value = text;
    field.style.position = "fixed";
    field.style.opacity = "0";
    document.body.appendChild(field);
    field.select();
    const copied = document.execCommand("copy");
    field.remove();
    return copied;
  } catch (error) {
    return false;
  }
}

function handlePostActions(event) {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;
  const like = target.closest("[data-like]");
  const comment = target.closest("[data-comment]");
  const share = target.closest("[data-share]");
  const remove = target.closest("[data-delete-post]");

  if (like) toggleLike(like.dataset.like);
  if (comment) openComments(comment.dataset.comment);
  if (share) sharePost(share.dataset.share);
  if (remove) deletePost(remove.dataset.deletePost);
}
postsList?.addEventListener("click", handlePostActions);
$("profilePostsList")?.addEventListener("click", handlePostActions);

// ------------------------------------------------------------
// 8. COMMENTAIRES
// ------------------------------------------------------------
async function openComments(postId) {
  activePostId = postId;
  commentsModal?.classList.add("active");
  if (commentsList) commentsList.innerHTML =
    `<p style="text-align:center;padding:20px;">Chargement des commentaires...</p>`;
  try {
    const { data, error } = await supabaseClient.from("comments")
      .select("id,post_id,user_id,content,created_at")
      .eq("post_id", postId).order("created_at", { ascending: true });
    if (error) throw error;

    const userIds = [...new Set((data || []).map(item => item.user_id))];
    let peopleById = {};
    if (userIds.length) {
      const { data: people, error: peopleError } = await supabaseClient.from("profiles")
        .select("id,full_name,username").in("id", userIds);
      if (peopleError) throw peopleError;
      (people || []).forEach(person => { peopleById[person.id] = person; });
    }

    if (commentsList) {
      commentsList.innerHTML = (data || []).map(item => {
        const person = peopleById[item.user_id] || {};
        const author = person.full_name || person.username || "Utilisateur";
        return `<div class="comment-item">
          <strong>${escapeHTML(author)}</strong>
          <p>${escapeHTML(item.content)}</p>
        </div>`;
      }).join("") || `<p style="text-align:center;color:#a5a5b0;padding:25px;">
        Aucun commentaire pour le moment. Sois le premier à commenter !
      </p>`;
    }
  } catch (error) {
    reportError("Impossible de charger les commentaires.", error);
  }
  commentInput?.focus();
}

function closeComments() {
  commentsModal?.classList.remove("active");
  activePostId = null;
  if (commentInput) commentInput.value = "";
}
$("closeCommentsBtn")?.addEventListener("click", closeComments);
commentsModal?.addEventListener("click", event => {
  if (event.target === commentsModal) closeComments();
});

async function sendComment() {
  const content = commentInput?.value.trim() || "";
  if (!content || !activePostId) return;
  if (!currentUser) return alert("Connecte-toi pour commenter.");
  if (sendCommentBtn) sendCommentBtn.disabled = true;

  const postId = activePostId;
  try {
    const { error } = await supabaseClient.from("comments").insert({
      post_id: postId,
      user_id: currentUser.id,
      content
    });
    if (error) throw error;
    commentInput.value = "";
    await openComments(postId);
    await loadPosts();
  } catch (error) {
    reportError("Impossible d'envoyer le commentaire.", error);
  } finally {
    if (sendCommentBtn) sendCommentBtn.disabled = false;
  }
}
sendCommentBtn?.addEventListener("click", sendComment);
commentInput?.addEventListener("keydown", event => {
  if (event.key === "Enter") {
    event.preventDefault();
    sendComment();
  }
});

// ------------------------------------------------------------
// 9. CERTIFICATION DREAMLIFE
// ------------------------------------------------------------
function closeVerificationModal() {
  if (!verificationModal) return;
  verificationModal.classList.remove("active");
  verificationModal.hidden = true;
}

async function updateVerificationButton() {
  if (!currentUser) return;
  if (!requestVerificationBtn) return;

  try {
    const { data, error } = await supabaseClient.from("verification_requests")
      .select("status").eq("user_id", currentUser.id).maybeSingle();
    if (error) throw error;

    profile.verified = data?.status === "approved";
    if (data?.status === "pending") {
      requestVerificationBtn.disabled = true;
      requestVerificationBtn.textContent = "Demande en attente";
    } else if (profile.verified) {
      requestVerificationBtn.disabled = true;
      requestVerificationBtn.textContent = "Compte certifié";
    } else {
      requestVerificationBtn.disabled = false;
      requestVerificationBtn.textContent = "Demander la certification";
    }
    if ($("profileVerifiedBadge")) $("profileVerifiedBadge").hidden = !profile.verified;
  } catch (error) {
    console.error("État de certification non chargé.", error);
  }
}

requestVerificationBtn?.addEventListener("click", () => {
  const menu = document.querySelector(".profile-more-menu");
  if (menu) menu.open = false;
  if ($("verificationUsername")) $("verificationUsername").value = "@" + profile.username;
  if (verificationModal) {
    verificationModal.hidden = false;
    verificationModal.classList.add("active");
  }
});
$("closeVerificationBtn")?.addEventListener("click", closeVerificationModal);
verificationModal?.addEventListener("click", event => {
  if (event.target === verificationModal) closeVerificationModal();
});

verificationForm?.addEventListener("submit", async event => {
  event.preventDefault();
  if (!currentUser) return alert("Connecte-toi pour envoyer une demande.");

  const full_name = $("verificationFullName")?.value.trim() || "";
  const username = ($("verificationUsername")?.value || "")
    .trim().replace(/^@+/, "").toLowerCase();
  const reason = $("verificationReason")?.value.trim() || "";
  if (!full_name || !username || !reason) {
    return alert("Remplis tous les champs avant d'envoyer ta demande.");
  }

  const submit = verificationForm.querySelector('[type="submit"]');
  if (submit) submit.disabled = true;
  try {
    const { data: existing, error: readError } = await supabaseClient.from("verification_requests")
      .select("status").eq("user_id", currentUser.id).maybeSingle();
    if (readError) throw readError;
    if (existing) {
      alert(existing.status === "pending"
        ? "Ta demande est déjà en attente."
        : "Une demande existe déjà pour ce compte. Contacte l'équipe DreamLife pour son suivi.");
      return;
    }

    const { error } = await supabaseClient.from("verification_requests").insert({
      user_id: currentUser.id,
      full_name,
      username,
      reason
    });
    if (error) throw error;

    verificationForm.reset();
    closeVerificationModal();
    await updateVerificationButton();
    alert("Ta demande a été envoyée et enregistrée dans DreamLife.");
  } catch (error) {
    reportError("La demande de certification n'a pas pu être envoyée.", error);
  } finally {
    if (submit) submit.disabled = false;
  }
});

// ------------------------------------------------------------
// 10. PARAMÈTRES DU PROFIL
// ------------------------------------------------------------
const settingsModal = profileSettingsModal;
const visibilitySelect = $("profileVisibility");
const notificationsToggle = $("profileNotificationsToggle");
const saveSettingsBtn = $("saveProfileSettingsBtn");

function closeSettings() {
  if (!settingsModal) return;
  settingsModal.classList.remove("active");
  settingsModal.hidden = true;
}

function showSettingsValues() {
  if (visibilitySelect) visibilitySelect.value = profileSettings.visibility;
  if (notificationsToggle) notificationsToggle.checked = profileSettings.notifications;
}

async function loadSettings() {
  if (!currentUser) return;
  const { data, error } = await supabaseClient.from("profile_settings")
    .select("visibility,notifications").eq("user_id", currentUser.id).maybeSingle();
  if (error) throw error;
  if (data) {
    profileSettings = {
      visibility: data.visibility || "public",
      notifications: data.notifications !== false
    };
  }
  showSettingsValues();
}

$("profileSettingsBtn")?.addEventListener("click", () => {
  const menu = document.querySelector(".profile-more-menu");
  if (menu) menu.open = false;
  showSettingsValues();
  if (settingsModal) {
    settingsModal.hidden = false;
    settingsModal.classList.add("active");
  }
});
$("closeProfileSettingsBtn")?.addEventListener("click", closeSettings);
settingsModal?.addEventListener("click", event => {
  if (event.target === settingsModal) closeSettings();
});

saveSettingsBtn?.addEventListener("click", async () => {
  if (!currentUser) return;
  profileSettings = {
    visibility: visibilitySelect?.value === "private" ? "private" : "public",
    notifications: notificationsToggle ? notificationsToggle.checked : true
  };
  saveSettingsBtn.disabled = true;
  try {
    const { error } = await supabaseClient.from("profile_settings").upsert({
      user_id: currentUser.id,
      visibility: profileSettings.visibility,
      notifications: profileSettings.notifications,
      updated_at: new Date().toISOString()
    }, { onConflict: "user_id" });
    if (error) throw error;
    closeSettings();
    alert("Tes paramètres ont été enregistrés.");
  } catch (error) {
    reportError("Impossible d'enregistrer les paramètres.", error);
  } finally {
    saveSettingsBtn.disabled = false;
  }
});

// ------------------------------------------------------------
// 11. MENU PROFIL : PARTAGE ET COPIE
// ------------------------------------------------------------
function closeProfileMoreMenu() {
  const menu = document.querySelector(".profile-more-menu");
  if (menu) menu.open = false;
}

function getProfileLink() {
  return `${DREAMLIFE_URL}?user=${encodeURIComponent(profile.username)}`;
}

$("shareProfileBtn")?.addEventListener("click", async () => {
  closeProfileMoreMenu();
  try {
    if (navigator.share) {
      await navigator.share({
        title: "Profil DreamLife de " + profile.name,
        text: "Découvre mon profil sur DreamLife !",
        url: getProfileLink()
      });
    } else {
      const copied = await copyToClipboard(getProfileLink());
      alert(copied ? "Lien du profil copié !" : "Impossible de partager le profil.");
    }
  } catch (error) {
    if (error.name !== "AbortError") alert("Le partage n'a pas pu être effectué.");
  }
});

$("copyProfileLinkBtn")?.addEventListener("click", async () => {
  closeProfileMoreMenu();
  const copied = await copyToClipboard(getProfileLink());
  alert(copied ? "Le lien de ton profil a été copié !" : "Impossible de copier le lien.");
});

// ------------------------------------------------------------
// 12. ABONNEMENTS ET COMPTEURS
// ------------------------------------------------------------
async function updateFollowCounts() {
  if (!currentUser) return;
  const [followersResult, followingResult] = await Promise.all([
    supabaseClient.from("follows").select("*", { count: "exact", head: true })
      .eq("following_id", currentUser.id),
    supabaseClient.from("follows").select("*", { count: "exact", head: true })
      .eq("follower_id", currentUser.id)
  ]);
  if (followersResult.error) throw followersResult.error;
  if (followingResult.error) throw followingResult.error;
  profile.followers = followersResult.count || 0;
  profile.following = followingResult.count || 0;
  renderProfile();
}

// ------------------------------------------------------------
// 13. NOTIFICATIONS
// ------------------------------------------------------------
async function showNotifications() {
  if (!currentUser) return;
  if (!profileSettings.notifications) {
    return alert("Les notifications sont désactivées dans tes paramètres.");
  }

  try {
    const { data, error } = await supabaseClient.from("notifications")
      .select("id,actor_id,type,post_id,is_read,created_at")
      .eq("recipient_id", currentUser.id)
      .order("created_at", { ascending: false }).limit(30);
    if (error) throw error;

    if (!data?.length) return alert("Tu n'as pas encore de notifications.");

    const labels = {
      like: "a aimé une publication",
      comment: "a commenté une publication",
      follow: "a commencé à te suivre",
      story: "a publié une story"
    };
    const lines = data.map(item =>
      `${item.is_read ? "•" : "🔵"} ${labels[item.type] || "Nouvelle activité"} — ${timeAgo(item.created_at)}`
    );
    alert("Notifications DreamLife\n\n" + lines.join("\n"));

    const unreadIds = data.filter(item => !item.is_read).map(item => item.id);
    if (unreadIds.length) {
      const { error: updateError } = await supabaseClient.from("notifications")
        .update({ is_read: true }).in("id", unreadIds);
      if (updateError) console.warn("Notifications non marquées comme lues.", updateError);
    }
  } catch (error) {
    reportError("Impossible de charger les notifications.", error);
  }
}

$("notificationBtn")?.addEventListener("click", showNotifications);

// ------------------------------------------------------------
// 14. NAVIGATION, RECHERCHE ET CRÉATION
// ------------------------------------------------------------
function showPage(page) {
  const showProfile = page === "profile";
  if (profileSection) profileSection.hidden = !showProfile;
  if (feedSection) feedSection.hidden = showProfile;
  if (storiesSection) storiesSection.hidden = showProfile;
  if (composer) composer.hidden = showProfile;
  if (photoPreview && showProfile) photoPreview.hidden = true;

  document.querySelectorAll(".nav-item").forEach(button => {
    button.classList.toggle("active", button.dataset.page === page);
  });
  if (showProfile) renderProfile();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.querySelectorAll(".nav-item").forEach(button => {
  button.addEventListener("click", () => {
    const page = button.dataset.page;
    if (page === "home" || page === "profile") {
      showPage(page);
    } else if (page === "friends") {
      alert("L'espace Amis sera développé dans une prochaine version de l'interface.");
    } else if (page === "notifications") {
      showNotifications();
    }
  });
});

$("createBtn")?.addEventListener("click", () => {
  showPage("home");
  postInput?.focus();
  composer?.scrollIntoView({ behavior: "smooth" });
});

$("searchBtn")?.addEventListener("click", () => {
  alert("La recherche globale des membres sera ajoutée dans une prochaine version.");
});

// ------------------------------------------------------------
// 15. CHARGEMENT DU COMPTE ET INITIALISATION
// ------------------------------------------------------------
let loadingUserId = null;

async function loadUserData(user) {
  if (!user || loadingUserId === user.id) return;
  loadingUserId = user.id;
  currentUser = user;
  showAuthenticatedApp(true);

  try {
    await loadProfileFromCloud();
    const results = await Promise.allSettled([
      loadPosts(),
      loadStories(),
      loadSettings(),
      updateVerificationButton()
    ]);

    const failed = results.find(result => result.status === "rejected");
    if (failed) {
      console.error("Certaines données DreamLife n'ont pas pu être chargées :", failed.reason);
      showAuthMessage("Certaines données n'ont pas pu être chargées. Recharge la page si nécessaire.");
    }
    renderProfile();
    renderStories();
    renderPosts();
    showPage("home");
  } catch (error) {
    reportError("DreamLife n'a pas pu charger ton profil.", error);
  } finally {
    loadingUserId = null;
  }
}

supabaseClient.auth.onAuthStateChange((event, session) => {
  const user = session?.user || null;
  currentUser = user;
  showAuthenticatedApp(Boolean(user));

  if (user) {
    // Décaler les requêtes hors du callback d'authentification Supabase.
    setTimeout(() => loadUserData(user), 0);
  } else {
    loadingUserId = null;
    posts = [];
    stories = [];
    renderPosts();
    renderStories();
  }
});

(async function initializeDreamLife() {
  showAuthenticatedApp(false);
  try {
    const { data, error } = await supabaseClient.auth.getSession();
    if (error) throw error;

    if (data.session?.user) {
      await loadUserData(data.session.user);
    } else {
      showAuthenticatedApp(false);
      showAuthMessage("");
    }
  } catch (error) {
    showAuthenticatedApp(false);
    showAuthMessage("Impossible de vérifier la session : " + error.message);
  }
})();
