// =================================
// DREAMLIFE - APPLICATION PRINCIPALE
// PROFIL + PUBLICATIONS + INTERACTIONS
// PARAMÈTRES + CERTIFICATION
// =================================

// =================================
// PROFIL UTILISATEUR
// =================================

const defaultProfile = {
  name: "Mon profil",
  username: "",
  bio: "",
  photo: "",
  followers: 0,
  following: 0
};

let profile = { ...defaultProfile };
const checkHTML = verified => verified
  ? ' <span title="Compte certifié" style="display:inline-block;background:#1d9bf0;color:#fff;border-radius:50%;width:15px;height:15px;font-size:10px;line-height:15px;text-align:center">✓</span>'
  : "";
let currentUser = null;

function getInitials(name) {
  return String(name || "JD")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part.charAt(0).toUpperCase())
    .join("") || "JD";
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}


// =================================
// STORIES
// =================================

let activeStories = [];

function renderStories() {
  const list = document.getElementById("storiesList");
  if (!list) return;

  const groups = new Map();
  activeStories.forEach(story => {
    if (!groups.has(story.user_id)) groups.set(story.user_id, []);
    groups.get(story.user_id).push(story);
  });
  const mine = currentUser?.id;

  const item = (id, name, photo, own) => `
    <div class="story-item" data-story="${id}">
      <div class="story-avatar" style="background:#8055ff">
        ${avatarHTML(photo, name)}
        ${own ? '<span class="story-plus">+</span>' : ""}
      </div>
      <span>${escapeHTML(own ? "Votre story" : name)}</span>
    </div>`;

  list.innerHTML = item(mine || "", profile.name, profile.photo, true) +
    [...groups].filter(([id]) => id !== mine)
      .map(([id, rows]) => item(id, rows[0].name, rows[0].photo)).join("");
}

function avatarHTML(photo, name) {
  return photo
    ? `<img src="${escapeHTML(photo)}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:50%">`
    : escapeHTML(getInitials(name));
}


// =================================
// PUBLICATIONS (SUPABASE)
// =================================

let posts = [];
let feedMessage = "Chargement des publications...";

function formatTime(date) {
  const minutes = Math.floor((Date.now() - new Date(date)) / 60000);
  if (minutes < 1) return "À l'instant";
  if (minutes < 60) return `Il y a ${minutes} min`;
  if (minutes < 1440) return `Il y a ${Math.floor(minutes / 60)} h`;
  return new Date(date).toLocaleDateString("fr-FR");
}

async function fetchProfiles(ids) {
  const unique = [...new Set(ids)];
  if (!unique.length) return new Map();

  const { data, error } = await supabaseClient
    .from("profiles")
    .select("id, full_name, username, avatar_url, is_verified")
    .in("id", unique);

  if (error) throw error;
  return new Map(data.map(row => [row.id, row]));
}

const POST_FIELDS = "id, user_id, visibility, allow_comments, content, image_url, created_at, post_likes(user_id), comments(id)";
let memberPosts = [];
let memberId = null;
let panelReload = null;

function toPost(row, authors, userId) {
  const author = authors.get(row.user_id);
  const name = author?.full_name || author?.username || "Membre DreamLife";

  return {
    id: row.id,
    authorId: row.user_id,
      visibility: row.visibility || "public",
      allowComments: row.allow_comments !== false,
    name,
    verified: author?.is_verified,
    initials: getInitials(name),
    avatar: author?.avatar_url || "",
    time: formatTime(row.created_at),
    createdAt: row.created_at,
    text: row.content || "",
    image: row.image_url,
    likes: row.post_likes.length,
    liked: row.post_likes.some(like => like.user_id === userId),
    comments: row.comments.length,
    isOwn: row.user_id === userId
  };
}

// « Pour toi » : intérêts (auteurs et mots aimés), popularité, fraîcheur, déjà vu
const feedScores = new Map();
function scorePosts(list) {
  let seen = {};
  try { seen = JSON.parse(localStorage.getItem("dl_seen")) || {}; } catch (e) {}
  const words = post => new Set(post.text.toLowerCase().match(/#?\p{L}{4,}/gu) || []);
  const authors = {}, topics = {};
  list.filter(p => p.liked && !p.isOwn).forEach(p => {
    authors[p.authorId] = (authors[p.authorId] || 0) + 1;
    words(p).forEach(w => { topics[w] = (topics[w] || 0) + 1; });
  });
  const added = list.filter(p => !feedScores.has(p.id));
  added.forEach(p => {
    const hours = Math.max(0, (Date.now() - new Date(p.createdAt)) / 36e5);
    const interest = Math.min(authors[p.authorId] || 0, 5)
      + Math.min([...words(p)].reduce((n, w) => n + (topics[w] || 0), 0), 5);
    const popularity = Math.log2(1 + p.likes + 2 * p.comments);
    feedScores.set(p.id, (1 + interest + popularity) / Math.pow(2 + hours / 12, 0.8)
      / (1 + 0.3 * (seen[p.id] || 0)) * (0.85 + 0.3 * Math.random()));
  });
  [...added].sort((a, b) => feedScores.get(b.id) - feedScores.get(a.id)).slice(0, 5)
    .forEach(p => { seen[p.id] = (seen[p.id] || 0) + 1; });
  try { localStorage.setItem("dl_seen", JSON.stringify(seen)); } catch (e) {}
}

async function loadPosts() {
  const userId = currentUser?.id;
  if (!userId) return;

  try {
    const { data, error } = await supabaseClient
      .from("posts")
      .select(POST_FIELDS)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) throw error;

    const authors = await fetchProfiles(data.map(row => row.user_id));
    if (currentUser?.id !== userId) return;

    posts = data.map(row => toPost(row, authors, userId));
    scorePosts(posts);
    feedMessage = "Aucune publication pour le moment. Sois le premier à publier !";
  } catch (error) {
    console.error(error);
    feedMessage = "Impossible de charger les publications. Vérifie ta connexion.";
  }

  renderPosts();
  if (memberId) await loadMemberPosts(memberId);
  else if (panelReload) await panelReload();
}

// Réduit les photos du téléphone avant l'envoi
async function compressImage(file, maxSize = 1600) {
  if (file.type === "image/gif") return file;

  try {
    const bitmap = await createImageBitmap(file);
    const ratio = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * ratio);
    canvas.height = Math.round(bitmap.height * ratio);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise(resolve =>
      canvas.toBlob(resolve, "image/jpeg", 0.82));
    return blob || file;
  } catch (error) {
    return file;
  }
}

async function uploadImage(bucket, file, maxSize) {
  const image = await compressImage(file, maxSize);
  const extension = (image.type.split("/")[1] || "jpg").replace("jpeg", "jpg");
  const path = `${currentUser.id}/${Date.now()}.${extension}`;

  const { error } = await supabaseClient.storage
    .from(bucket)
    .upload(path, image, { contentType: image.type });

  if (error) throw error;

  const { data } = supabaseClient.storage.from(bucket).getPublicUrl(path);
  return { path, url: data.publicUrl };
}


// =================================
// ÉLÉMENTS PRINCIPAUX
// =================================

const postsList = document.getElementById("postsList");
const postInput = document.getElementById("postInput");
const createPostBtn = document.getElementById("createPostBtn");
const photoInput = document.getElementById("photoInput");
const photoPreview = document.getElementById("photoPreview");

const profileSection = document.getElementById("profileSection");
const feedSection = document.getElementById("feedSection");
const storiesSection = document.getElementById("storiesSection");
const composer = document.querySelector(".composer");

let selectedPhotoFile = null;
let selectedPhotoURL = null;


// =================================
// AFFICHER LES PUBLICATIONS
// =================================

const icon = (path, filled) => `<svg viewBox="0 0 24 24" width="24" height="24" fill="${filled ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
const ICONS = {
  like: "M12 20s-8-4.6-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.500C20 15.400 12 20 12 20z",
  comment: "M21 11.5a8.4 8.4 0 0 1-12.6 7.3L3 20l1.3-5A8.4 8.4 0 1 1 21 11.5z",
  share: "M22 3 11 14M22 3l-7 19-4-8-8-4z",
  save: "M6 3h12v18l-6-4-6 4z"
};

function createPostHTML(post) {
  const saved = savedIds().includes(post.id);
  return `
    <article class="post-card dl-post" data-view-id="${post.id}">
      <div class="post-header">
        <div class="post-avatar" data-profile="${post.authorId}" style="overflow:hidden;cursor:pointer">${post.avatar
          ? `<img src="${escapeHTML(post.avatar)}" alt="" style="width:100%;height:100%;object-fit:cover">`
          : escapeHTML(post.initials)}</div>
        <div class="post-user" data-profile="${post.authorId}" style="cursor:pointer;flex:1">
          <strong>${escapeHTML(post.name)}${checkHTML(post.verified)}</strong>
          <span>${escapeHTML(post.time)} · ${AUDIENCES[post.visibility]}</span>
        </div>
        <button class="dl-more" data-menu="${post.id}" aria-label="Options de la publication">⋯</button>
      </div>

      ${post.text ? `<p class="post-text">${escapeHTML(post.text)}</p>` : ""}

      ${post.image ? `<img src="${escapeHTML(post.image)}" alt="Photo publiée" class="post-image" loading="lazy">` : ""}

      <div class="dl-actions">
        <button class="${post.liked ? "dl-liked" : ""}" data-like="${post.id}" aria-label="J'aime">${icon(ICONS.like, post.liked)}<span>${Number(post.likes) || 0}</span></button>
        <button data-comment="${post.id}" aria-label="Commenter">${icon(ICONS.comment)}<span>${post.allowComments ? Number(post.comments) || 0 : "Désactivés"}</span></button>
        <button data-share="${post.id}" aria-label="Partager">${icon(ICONS.share)}</button>
        <button class="dl-save" data-save="${post.id}" aria-label="Enregistrer">${icon(ICONS.save, saved)}</button>
      </div>
    </article>
  `;
}

const hiddenIds = () => currentUser ? read("dl_hidden_" + currentUser.id, []) : [];

function renderPosts() {
  if (postsList) {
    const hidden = hiddenIds();
    const visible = posts.filter(post => !hidden.includes(post.id))
      .sort((a, b) => (feedScores.get(b.id) ?? Infinity) - (feedScores.get(a.id) ?? Infinity));
    postsList.innerHTML = visible.length
      ? visible.map(createPostHTML).join("")
      : `<p style="text-align:center;color:#a5a5b0;padding:25px;">${feedMessage}</p>`;
    postsList.querySelectorAll("[data-view-id]").forEach(card => viewObserver.observe(card));
  }
  renderProfilePosts();
}

function renderProfilePosts() {
  const list = document.getElementById("profilePostsList");
  const count = document.getElementById("profilePostsCount");
  const ownPosts = posts.filter(post => post.isOwn === true);

  if (count) count.textContent = ownPosts.length;
  if (!list) return;

  if (ownPosts.length === 0) {
    list.innerHTML = `
      <p style="text-align:center;color:#a5a5b0;padding:25px;">
        Tu n'as pas encore publié. Tes publications apparaîtront ici.
      </p>
    `;
    return;
  }

  list.innerHTML = ownPosts.map(createPostHTML).join("");
}


// =================================
// AFFICHER LE PROFIL
// =================================

function renderProfile() {
  const name = document.getElementById("profileName");
  const username = document.getElementById("profileUsername");
  const bio = document.getElementById("profileBio");
  const initials = document.getElementById("profileInitials");
  const photo = document.getElementById("profilePhoto");

  if (name) name.textContent = profile.name;
  if (username) username.textContent = "@" + profile.username;
  if (bio) bio.textContent = profile.bio;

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

  const followers = document.getElementById("profileFollowersCount");
  const following = document.getElementById("profileFollowingCount");

  if (followers) followers.textContent = profile.followers;
  if (following) following.textContent = profile.following;

  const badge = document.getElementById("profileVerifiedBadge");
  if (badge) badge.hidden = !profile.verified;

  const composerAvatar = document.querySelector(".composer-avatar");
  if (composerAvatar) {
    composerAvatar.textContent = getInitials(profile.name);
    composerAvatar.style.color = profile.photo ? "transparent" : "";
    composerAvatar.style.backgroundImage = profile.photo
      ? `url("${profile.photo}")`
      : "";
    composerAvatar.style.backgroundSize = "cover";
    composerAvatar.style.backgroundPosition = "center";
  }

  renderProfilePosts();
}


// =================================
// MODIFIER LE PROFIL
// =================================

async function editProfile() {
  const newName = prompt("Quel est ton nom ?", profile.name);
  if (newName === null) return;

  if (!newName.trim()) {
    alert("Le nom ne peut pas être vide.");
    return;
  }

  const newUsername = prompt(
    "Choisis ton nom d'utilisateur (sans @).",
    profile.username
  );
  if (newUsername === null) return;

  const cleanUsername = newUsername.trim()
    .replace(/^@+/, "")
    .replace(/\s+/g, "")
    .toLowerCase();

  if (!cleanUsername) {
    alert("Le nom d'utilisateur ne peut pas être vide.");
    return;
  }

  const newBio = prompt("Écris ta biographie :", profile.bio);
  if (newBio === null) return;

  const saved = await saveProfile({
    full_name: newName.trim(),
    username: cleanUsername,
    bio: newBio.trim()
  });

  if (saved) alert("Ton profil a été mis à jour !");
}

async function saveProfile(changes) {
  if (!currentUser) return false;

  const { data, error } = await supabaseClient
    .from("profiles")
    .update({ ...changes, updated_at: new Date().toISOString() })
    .eq("id", currentUser.id)
    .select()
    .single();

  if (error) {
    alert(error.code === "23505"
      ? "Ce nom d'utilisateur est déjà pris."
      : "Enregistrement impossible : " + error.message);
    return false;
  }

  applyProfile(data);
  await loadPosts();
  return true;
}

function applyProfile(row) {
  profile.name = row.full_name || row.username || "Mon profil";
  profile.username = row.username || "";
  profile.bio = row.bio || "";
  profile.photo = row.avatar_url || "";
  profile.verified = Boolean(row.is_verified);
  profile.isAdmin = Boolean(row.is_admin);
  reportsBtn.hidden = !profile.isAdmin;
  const badge = document.getElementById("profileVerifiedBadge");
  if (badge) badge.hidden = !profile.verified;
  renderProfile();
  renderStories();
  updateVerificationButton();
}

document.getElementById("editProfileBtn")
  ?.addEventListener("click", editProfile);


// =================================
// PHOTO DE PROFIL
// =================================

const profilePhotoInput = document.createElement("input");
profilePhotoInput.type = "file";
profilePhotoInput.accept = "image/*";
profilePhotoInput.hidden = true;
document.body.appendChild(profilePhotoInput);

const profileAvatar = document.getElementById("profileAvatar");

if (profileAvatar) {
  profileAvatar.style.cursor = "pointer";
  profileAvatar.title = "Changer la photo de profil";
  profileAvatar.addEventListener("click", () => profilePhotoInput.click());
}

profilePhotoInput.addEventListener("change", async () => {
  const file = profilePhotoInput.files[0];
  profilePhotoInput.value = "";
  if (!file || !currentUser) return;

  if (!file.type.startsWith("image/") || file.size > 10 * 1024 * 1024) {
    alert("Choisis une image de moins de 10 Mo.");
    return;
  }

  try {
    const { url } = await uploadImage("avatars", file, 600);
    if (await saveProfile({ avatar_url: url })) {
      alert("Photo de profil mise à jour !");
    }
  } catch (error) {
    alert("Envoi de la photo impossible : " + error.message);
  }
});

// =================================
// APERÇU PHOTO DE PUBLICATION
// =================================

if (photoInput) {
  photoInput.addEventListener("change", () => {
    const file = photoInput.files[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      alert("Choisis une image valide.");
      photoInput.value = "";
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      alert("Choisis une photo de moins de 10 Mo.");
      photoInput.value = "";
      return;
    }

    selectedPhotoFile = file;

    if (selectedPhotoURL) URL.revokeObjectURL(selectedPhotoURL);
    selectedPhotoURL = URL.createObjectURL(file);

    if (photoPreview) {
      photoPreview.hidden = false;
      photoPreview.innerHTML = `
        <img src="${selectedPhotoURL}"
          alt="Aperçu de la photo"
          style="width:100%;max-height:250px;object-fit:cover;border-radius:14px;">
      `;
    }
  });
}


// =================================
// CRÉER UNE PUBLICATION
// =================================

let publishing = false;

const AUDIENCES = {
  public: "🌍 Public",
  friends: "👥 Amis",
  private: "🔒 Moi uniquement"
};

const audienceBar = document.createElement("div");
audienceBar.style.cssText = "display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin:8px 4px;font-size:14px";
audienceBar.innerHTML = `
  <label>Qui peut voir : <select id="postAudience" style="padding:8px;border-radius:10px">
    ${Object.entries(AUDIENCES).map(([value, label]) => `<option value="${value}">${label}</option>`).join("")}
  </select></label>
  <label><input type="checkbox" id="postComments" checked> Commentaires</label>`;
const audienceSelect = audienceBar.querySelector("#postAudience");
const commentsToggle = audienceBar.querySelector("#postComments");

async function createPost() {
  if (!postInput || !currentUser || publishing) return;

  const text = postInput.value.trim();

  if (!text && !selectedPhotoFile) {
    alert("Ajoute un texte ou une photo avant de publier.");
    return;
  }

  publishing = true;
  createPostBtn.disabled = true;
  let uploaded = null;

  try {
    if (selectedPhotoFile) {
      uploaded = await uploadImage("posts", selectedPhotoFile, 1600);
    }

    const { error } = await supabaseClient.from("posts").insert({
      user_id: currentUser.id,
      content: text,
      visibility: audienceSelect.value,
      allow_comments: read("dl_comments", true),
      image_url: uploaded?.url || null
    });

    if (error) throw error;

    resetComposer();
    closeCreate();
    await loadPosts();
    showPage("home");
  } catch (error) {
    if (uploaded) {
      await supabaseClient.storage.from("posts").remove([uploaded.path]);
    }
    alert("Publication impossible : " + error.message);
  } finally {
    publishing = false;
    createPostBtn.disabled = false;
  }
}

function resetComposer() {
  postInput.value = "";
  selectedPhotoFile = null;
  if (selectedPhotoURL) URL.revokeObjectURL(selectedPhotoURL);
  selectedPhotoURL = null;
  if (photoInput) photoInput.value = "";
  if (photoPreview) photoPreview.innerHTML = "";
}

createPostBtn?.addEventListener("click", createPost);

postInput?.addEventListener("keydown", event => {
  if (event.key === "Enter") {
    event.preventDefault();
    createPost();
  }
});

// =================================
// CERTIFICATION DREAMLIFE
// =================================

const requestVerificationBtn =
  document.getElementById("requestVerificationBtn");
const verificationModal =
  document.getElementById("verificationModal");
const closeVerificationBtn =
  document.getElementById("closeVerificationBtn");
const verificationForm =
  document.getElementById("verificationForm");

const verificationFullName =
  document.getElementById("verificationFullName");
const verificationUsername =
  document.getElementById("verificationUsername");
const verificationReason =
  document.getElementById("verificationReason");

let verificationStatus = null;

function updateVerificationButton() {
  if (!requestVerificationBtn) return;
  const pending = !profile.verified && verificationStatus === "pending";
  requestVerificationBtn.disabled = profile.verified || pending;
  requestVerificationBtn.textContent = profile.verified
    ? "Compte certifié ✓"
    : pending ? "Demande en attente" : "Demander la certification";
}

function openVerificationModal() {
  if (!verificationModal) return;

  if (verificationUsername) {
    verificationUsername.value = "@" + profile.username;
  }

  verificationModal.hidden = false;
  verificationModal.classList.add("active");
}

function closeVerificationModal() {
  if (!verificationModal) return;
  verificationModal.classList.remove("active");
  verificationModal.hidden = true;
}

closeVerificationBtn?.addEventListener("click", closeVerificationModal);

verificationModal?.addEventListener("click", event => {
  if (event.target === verificationModal) closeVerificationModal();
});


// =================================
// MENU À TROIS POINTS DU PROFIL
// =================================

const profileMoreMenu =
  document.querySelector(".profile-more-menu");
const shareProfileBtn =
  document.getElementById("shareProfileBtn");
const copyProfileLinkBtn =
  document.getElementById("copyProfileLinkBtn");
const profileSettingsBtn =
  document.getElementById("profileSettingsBtn");

function closeProfileMoreMenu() {
  if (profileMoreMenu) profileMoreMenu.open = false;
}

function getProfileLink() {
  return window.location.origin + window.location.pathname +
    "?u=" + encodeURIComponent(profile.username);
}

async function copyToClipboard(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }

    const temporaryInput = document.createElement("textarea");
    temporaryInput.value = text;
    temporaryInput.style.position = "fixed";
    temporaryInput.style.opacity = "0";
    document.body.appendChild(temporaryInput);
    temporaryInput.select();

    const copied = document.execCommand("copy");
    temporaryInput.remove();

    return copied;
  } catch (error) {
    return false;
  }
}

requestVerificationBtn?.addEventListener("click", () => {
  closeProfileMoreMenu();
  openVerificationModal();
});

shareProfileBtn?.addEventListener("click", async () => {
  closeProfileMoreMenu();

  const link = getProfileLink();

  if (navigator.share) {
    try {
      await navigator.share({
        title: "Profil DreamLife de " + profile.name,
        text: "Découvre mon profil sur DreamLife !",
        url: link
      });
    } catch (error) {
      if (error.name !== "AbortError") {
        alert("Le partage n'a pas pu être effectué.");
      }
    }
  } else {
    const copied = await copyToClipboard(link);
    alert(copied
      ? "Lien du profil copié ! Tu peux maintenant le partager."
      : "Impossible de partager le profil sur cet appareil.");
  }
});

copyProfileLinkBtn?.addEventListener("click", async () => {
  closeProfileMoreMenu();

  const copied = await copyToClipboard(getProfileLink());

  alert(copied
    ? "Le lien de ton profil a été copié !"
    : "Impossible de copier le lien. Réessaie.");
});


// =================================
// ENVOYER UNE DEMANDE DE CERTIFICATION
// =================================

verificationForm?.addEventListener("submit", async event => {
  event.preventDefault();
  if (!currentUser) return;

  const fullName = verificationFullName?.value.trim();
  const reason = verificationReason?.value.trim();

  if (!fullName || !reason) {
    alert("Remplis tous les champs avant d'envoyer ta demande.");
    return;
  }

  const { error } = await supabaseClient.from("verification_requests").insert({
    user_id: currentUser.id,
    full_name: fullName,
    username: profile.username,
    reason
  });

  if (error && error.code !== "23505") {
    alert("Envoi impossible : " + error.message);
    return;
  }

  verificationForm.reset();
  closeVerificationModal();
  await loadAccount();
  alert(error ? "Tu as déjà envoyé une demande." : "Ta demande a été envoyée !");
});


// =================================
// PARAMÈTRES DU PROFIL
// =================================

const settingsModal =
  document.getElementById("profileSettingsModal");
const closeSettingsBtn =
  document.getElementById("closeProfileSettingsBtn");
const visibilitySelect =
  document.getElementById("profileVisibility");
const notificationsToggle =
  document.getElementById("profileNotificationsToggle");
const saveSettingsBtn =
  document.getElementById("saveProfileSettingsBtn");
const settingsEditProfileBtn =
  document.getElementById("settingsEditProfileBtn");

const defaultSettings = {
  visibility: "public",
  notifications: true
};

let profileSettings = { ...defaultSettings };

async function loadAccount() {
  const userId = currentUser?.id;
  if (!userId) return;

  const [settings, request] = await Promise.all([
    supabaseClient.from("profile_settings")
      .select("visibility, notifications").eq("user_id", userId).maybeSingle(),
    supabaseClient.from("verification_requests")
      .select("status").eq("user_id", userId).maybeSingle()
  ]);
  if (currentUser?.id !== userId) return;

  profileSettings = { ...defaultSettings, ...(settings.data || {}) };
  verificationStatus = request.data?.status || null;
  showSettingsValues();
  audienceSelect.value = profileSettings.visibility === "private" ? "friends" : "public";
  updateVerificationButton();
}

function showSettingsValues() {
  if (visibilitySelect) {
    visibilitySelect.value = profileSettings.visibility;
  }

  if (notificationsToggle) {
    notificationsToggle.checked = profileSettings.notifications;
  }
}

function openSettings() {
  if (!settingsModal) {
    alert("La fenêtre des paramètres est introuvable dans index.html.");
    return;
  }

  showSettingsValues();
  settingsModal.hidden = false;
  settingsModal.classList.add("active");
}

function closeSettings() {
  if (!settingsModal) return;
  settingsModal.classList.remove("active");
  settingsModal.hidden = true;
}

profileSettingsBtn?.addEventListener("click", () => {
  closeProfileMoreMenu();
  openSettings();
});

closeSettingsBtn?.addEventListener("click", closeSettings);

settingsModal?.addEventListener("click", event => {
  if (event.target === settingsModal) closeSettings();
});

settingsEditProfileBtn?.addEventListener("click", () => {
  closeSettings();
  editProfile();
});

saveSettingsBtn?.addEventListener("click", async () => {
  if (!currentUser) return;

  const changes = {
    visibility: visibilitySelect?.value === "private" ? "private" : "public",
    notifications: notificationsToggle ? notificationsToggle.checked : true
  };

  const { error } = await supabaseClient.from("profile_settings").upsert({
    user_id: currentUser.id,
    ...changes,
    updated_at: new Date().toISOString()
  });

  if (error) {
    alert("Enregistrement impossible : " + error.message);
    return;
  }

  profileSettings = changes;
  audienceSelect.value = changes.visibility === "private" ? "friends" : "public";
  closeSettings();
  await loadBadge();
  alert("Tes paramètres ont été enregistrés !");
  backToSettings();
});

document.getElementById("settingsPhotoBtn")?.addEventListener("click", () => {
  closeSettings();
  profilePhotoInput.click();
});

document.getElementById("settingsVerifyBtn")?.addEventListener("click", () => {
  closeSettings();
  if (profile.verified) alert("Ton compte est déjà certifié ✓");
  else if (verificationStatus === "pending") alert("Ta demande est en attente.");
  else openVerificationModal();
});

document.getElementById("settingsLogoutBtn")?.addEventListener("click", () => {
  closeSettings();
  document.querySelector(".auth-logout-btn")?.click();
});

// =================================
// COMMENTAIRES
// =================================

let activePostId = null;

const commentsModal = document.getElementById("commentsModal");
const commentsList = document.getElementById("commentsList");
const commentInput = document.getElementById("commentInput");
const sendCommentBtn = document.getElementById("sendCommentBtn");
const closeCommentsBtn = document.getElementById("closeCommentsBtn");

async function renderComments() {
  if (!commentsList || activePostId === null) return;
  const postId = activePostId;

  const message = text => `<p style="text-align:center;color:#a5a5b0;padding:25px;">${text}</p>`;

  try {
    const { data, error } = await supabaseClient
      .from("comments")
      .select("id, user_id, content, created_at")
      .eq("post_id", postId)
      .order("created_at", { ascending: true });

    if (error) throw error;

    const authors = await fetchProfiles(data.map(row => row.user_id));
    if (activePostId !== postId) return;

    commentsList.innerHTML = data.length
      ? data.map(row => `
        <div class="comment-item">
          <strong data-profile="${row.user_id}" style="cursor:pointer">${escapeHTML(authors.get(row.user_id)?.full_name || "Membre DreamLife")}</strong>
          <p>${escapeHTML(row.content)}</p>
          ${row.user_id === currentUser.id || profile.isAdmin
            ? `<button data-delete-comment="${row.id}" aria-label="Supprimer le commentaire" style="background:none;border:0;color:#a5a5b0">🗑 Supprimer</button>`
            : ""}
        </div>
      `).join("")
      : message("Aucun commentaire pour le moment. Sois le premier à commenter !");
  } catch (error) {
    console.error(error);
    commentsList.innerHTML = message("Impossible de charger les commentaires.");
  }
}

function lockComments(postId) {
  const post = findPost(postId);
  const locked = post && !post.allowComments && !post.isOwn;
  if (commentInput) {
    commentInput.disabled = locked;
    commentInput.placeholder = locked ? "Les commentaires sont désactivés" : "Écrire un commentaire...";
  }
  if (sendCommentBtn) sendCommentBtn.disabled = locked;
}

function openComments(postId) {
  activePostId = postId;

  if (commentsModal) {
    commentsModal.classList.add("active");
  }

  if (commentsList) commentsList.innerHTML = "";
  lockComments(postId);
  renderComments();
  commentInput?.focus();
}

function closeComments() {
  commentsModal?.classList.remove("active");
  activePostId = null;

  if (commentInput) commentInput.value = "";
}

let sendingComment = false;

async function sendComment() {
  if (!commentInput || activePostId === null || !currentUser || sendingComment) return;

  const text = commentInput.value.trim();

  if (!text) {
    alert("Écris un commentaire avant de publier.");
    return;
  }

  sendingComment = true;
  const { error } = await supabaseClient.from("comments").insert({
    post_id: activePostId,
    user_id: currentUser.id,
    content: text
  });
  sendingComment = false;

  if (error) {
    alert("Commentaire impossible : " + error.message);
    return;
  }

  commentInput.value = "";
  await renderComments();
  await loadPosts();
}

sendCommentBtn?.addEventListener("click", sendComment);

commentInput?.addEventListener("keydown", event => {
  if (event.key === "Enter") {
    event.preventDefault();
    sendComment();
  }
});

closeCommentsBtn?.addEventListener("click", closeComments);

commentsModal?.addEventListener("click", event => {
  if (event.target === commentsModal) closeComments();
});


// =================================
// LIKES, COMMENTAIRES ET PARTAGES
// =================================

const findPost = id =>
  memberPosts.find(item => item.id === id) || posts.find(item => item.id === id);

async function handlePostActions(event) {
  const target = event.target;
  if (!(target instanceof Element)) return;

  const likeButton = target.closest("[data-like]");
  const commentButton = target.closest("[data-comment]");
  const shareButton = target.closest("[data-share]");

  const deleteButton = target.closest("[data-delete]");
  const reportButton = target.closest("[data-report]");
  const saveButton = target.closest("[data-save]");

  if (saveButton && currentUser) {
    const id = saveButton.dataset.save;
    const list = savedIds();
    const next = list.includes(id) ? list.filter(item => item !== id) : [id, ...list];
    store("dl_saved_" + currentUser.id, next);
    renderPosts();
    if (memberId) await loadMemberPosts(memberId);
    else if (panelReload) await panelReload();
  }

  if (reportButton && currentUser) {
    if (!confirm("Signaler cette publication à l'administrateur ?")) return;
    const { error } = await supabaseClient.from("reports")
      .insert({ reporter_id: currentUser.id, post_id: reportButton.dataset.report });
    alert(!error ? "Merci, la publication a été signalée."
      : error.code === "23505" ? "Tu as déjà signalé cette publication."
      : "Signalement impossible : " + error.message);
  }

  if (likeButton && currentUser) {
    const post = findPost(likeButton.dataset.like);
    if (!post || post.busy) return;
    post.busy = true;

    const table = supabaseClient.from("post_likes");
    const { error } = post.liked
      ? await table.delete().eq("post_id", post.id).eq("user_id", currentUser.id)
      : await table.insert({ post_id: post.id, user_id: currentUser.id });

    if (error && error.code !== "23505") {
      post.busy = false;
      alert("Action impossible : " + error.message);
      return;
    }

    await loadPosts();
  }

  if (deleteButton && currentUser) {
    if (!confirm("Supprimer cette publication ?")) return;

    const post = findPost(deleteButton.dataset.delete);
    const { error } = await supabaseClient
      .from("posts").delete().eq("id", deleteButton.dataset.delete);

    if (error) {
      alert("Suppression impossible : " + error.message);
      return;
    }

    const path = post?.image?.split("/object/public/posts/")[1];
    if (path) await supabaseClient.storage.from("posts").remove([path]);

    await loadPosts();
  }

  if (commentButton) {
    openComments(commentButton.dataset.comment);
  }

  if (shareButton) {
    const post = findPost(shareButton.dataset.share);

    if (!post) return;

    const shareText = post.text ||
      "Découvrez cette publication sur DreamLife.";

    if (navigator.share) {
      navigator.share({
        title: "DreamLife",
        text: shareText,
        url: getProfileLink()
      }).catch(() => {});
    } else {
      copyToClipboard(shareText).then(copied => {
        alert(copied
          ? "Publication copiée !"
          : "Impossible de copier cette publication.");
      });
    }
  }
}

postsList?.addEventListener("click", handlePostActions);

document.getElementById("profilePostsList")
  ?.addEventListener("click", handlePostActions);


// =================================
// NAVIGATION ENTRE LES PAGES
// =================================

function showPage(page) {
  const showProfile = page === "profile";

  if (profileSection) profileSection.hidden = !showProfile;
  if (feedSection) feedSection.hidden = showProfile;
  if (storiesSection) storiesSection.hidden = showProfile;
  if (composer) composer.hidden = showProfile;
  if (photoPreview) photoPreview.hidden = showProfile;

  document.querySelectorAll(".nav-item").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.page === page
    );
  });

  if (showProfile) renderProfile();

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}

document.querySelectorAll(".nav-item").forEach(button => {
  button.addEventListener("click", () => {
    const page = button.dataset.page;

    if (page === "home" || page === "profile") {
      showPage(page);
    } else if (page === "friends") {
      openFriends();
    } else if (page === "notifications") {
      openNotifications();
    }
  });
});


// =================================
// BOUTON DE CRÉATION
// =================================

document.getElementById("createBtn")?.addEventListener("click", () => {
  showPage("home");
  postInput?.focus();

  composer?.scrollIntoView({
    behavior: "smooth"
  });
});


// =================================
// PANNEAU (AMIS, NOTIFICATIONS, STORIES)
// =================================

const panel = document.createElement("div");
panel.id = "socialPanel";
panel.hidden = true;
panel.style.cssText = "position:fixed;inset:0;z-index:900;background:#0d0d12;color:#fff;overflow-y:auto;padding:16px";
panel.innerHTML = `
  <div style="display:flex;justify-content:space-between;align-items:center">
    <h2 id="panelTitle"></h2>
    <button id="panelClose" aria-label="Fermer" style="background:none;border:0;color:#fff;font-size:28px">✕</button>
  </div>
  <div id="panelBody"></div>`;
document.body.appendChild(panel);
const panelBody = panel.querySelector("#panelBody");

function openPanel(title, html) {
  panelReload = null;
  panel.classList.remove("tk");
  delete panel.querySelector("#panelTitle").dataset.profile;
  memberId = null;
  panel.scrollTop = 0;
  panel.querySelector("#panelTitle").textContent = title;
  panelBody.innerHTML = html;
  panel.hidden = false;
}

function closePanel() {
  closeCreate();
  panelReload = null;
  memberId = null;
  memberPosts = [];
  panel.hidden = true;
  panelBody.innerHTML = "";
}

panel.querySelector("#panelClose").addEventListener("click", closePanel);

const note = text => `<p style="text-align:center;color:#a5a5b0;padding:20px">${escapeHTML(text)}</p>`;
const smallAvatar = (photo, name) => `<div style="width:42px;height:42px;flex:none;border-radius:50%;background:#8055ff;display:flex;align-items:center;justify-content:center">${avatarHTML(photo, name)}</div>`;
const actionStyle = "border:0;border-radius:18px;padding:8px 14px;background:#8055ff;color:#fff";


// =================================
// AMIS ET RECHERCHE
// =================================

let searchTimer;

function openFriends() {
  openPanel("Membres", `
    <input id="memberSearch" placeholder="Rechercher un nom ou un pseudo" style="width:100%;box-sizing:border-box;padding:12px;border-radius:20px;border:0">
    <div id="memberList"></div>`);
  panelBody.querySelector("#memberSearch").addEventListener("input", event => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => loadMembers(event.target.value), 300);
  });
  loadMembers("");
}

async function loadMembers(term) {
  const list = panelBody.querySelector("#memberList");
  if (!list || !currentUser) return;

  let query = supabaseClient
    .from("profiles")
    .select("id, full_name, username, avatar_url, is_verified")
    .neq("id", currentUser.id)
    .limit(30);

  const clean = term.replace(/[,()%*\\"]/g, "").trim();
  if (clean) query = query.or(`full_name.ilike.%${clean}%,username.ilike.%${clean}%`);

  const [members, follows] = await Promise.all([
    query,
    supabaseClient.from("follows").select("following_id").eq("follower_id", currentUser.id)
  ]);

  if (members.error || follows.error) {
    list.innerHTML = note("Chargement impossible : " + (members.error || follows.error).message);
    return;
  }

  const followed = new Set(follows.data.map(row => row.following_id));

  list.innerHTML = members.data.length
    ? members.data.map(member => memberRow(member, followed)).join("")
    : note("Aucun membre trouvé.");
}

function memberRow(member, followed) {
  const name = member.full_name || member.username || "Membre DreamLife";
  const isFollowed = followed.has(member.id);
  return `
    <div style="display:flex;align-items:center;gap:10px;padding:10px 0">
      <div data-profile="${member.id}" style="display:flex;flex:1;align-items:center;gap:10px;cursor:pointer">
        ${smallAvatar(member.avatar_url, name)}
        <div><strong>${escapeHTML(name)}</strong>${checkHTML(member.is_verified)}<br><small>@${escapeHTML(member.username || "")}</small></div>
      </div>
      ${member.id === currentUser.id ? "" : `<button data-follow="${member.id}" data-followed="${isFollowed ? 1 : ""}" style="${actionStyle}">${isFollowed ? "Abonné ✓" : "S'abonner"}</button>`}
    </div>`;
}


// =================================
// PROFIL D'UN MEMBRE ET LISTES
// =================================

async function openProfile(userId) {
  if (!currentUser || !userId) return;
  closeComments();

  if (userId === currentUser.id) {
    closePanel();
    showPage("profile");
    return;
  }

  openPanel("Profil", note("Chargement..."));
  memberId = userId;

  const count = column => supabaseClient
    .from("follows").select("*", { count: "exact", head: true }).eq(column, userId);

  const [member, followers, following, mine] = await Promise.all([
    supabaseClient.from("profiles")
      .select("id, full_name, username, bio, avatar_url, is_verified")
      .eq("id", userId).maybeSingle(),
    count("following_id"),
    count("follower_id"),
    supabaseClient.from("follows").select("following_id")
      .eq("follower_id", currentUser.id).eq("following_id", userId)
  ]);
  if (memberId !== userId) return;

  if (member.error || !member.data) {
    panelBody.innerHTML = note("Profil introuvable.");
    return;
  }

  const row = member.data;
  const name = row.full_name || row.username || "Membre DreamLife";
  const isFollowed = Boolean(mine.data?.length);
  const stat = (kind, total, label) => `<button data-list="${kind}" data-user="${userId}" style="background:none;border:0;color:#fff;font-size:15px"><strong>${total || 0}</strong><br>${label}</button>`;

  panelBody.innerHTML = `
    <div style="text-align:center">
      <div style="width:90px;height:90px;margin:auto;border-radius:50%;background:#8055ff;display:flex;align-items:center;justify-content:center;font-size:28px">${avatarHTML(row.avatar_url, name)}</div>
      <h3 style="margin:10px 0 0">${escapeHTML(name)}${checkHTML(row.is_verified)}</h3>
      <p style="color:#a5a5b0;margin:4px">@${escapeHTML(row.username || "")}</p>
      <p>${escapeHTML(row.bio || "")}</p>
      <div style="display:flex;justify-content:center;gap:24px;margin:12px">
        ${stat("followers", followers.count, "Abonnés")}
        ${stat("following", following.count, "Abonnements")}
      </div>
      <button data-follow="${userId}" data-followed="${isFollowed ? 1 : ""}" style="${actionStyle}">${isFollowed ? "Abonné ✓" : "S'abonner"}</button>
    </div>
    <div id="memberPosts">${note("Chargement...")}</div>`;

  await loadMemberPosts(userId);
}

async function loadMemberPosts(userId) {
  const { data, error } = await supabaseClient
    .from("posts").select(POST_FIELDS)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(50);

  const list = panelBody.querySelector("#memberPosts");
  if (!list || memberId !== userId) return;
  if (error) {
    list.innerHTML = note("Impossible de charger les publications.");
    return;
  }

  const authors = await fetchProfiles([userId]);
  memberPosts = data.map(row => toPost(row, authors, currentUser.id));
  list.innerHTML = memberPosts.length
    ? memberPosts.map(createPostHTML).join("")
    : note("Aucune publication pour le moment.");
}

async function openList(userId, kind) {
  if (!currentUser) return;
  const followers = kind === "followers";
  openPanel(followers ? "Abonnés" : "Abonnements", note("Chargement..."));
  memberId = null;

  try {
    const wanted = followers ? "follower_id" : "following_id";
    const links = await supabaseClient.from("follows").select(wanted)
      .eq(followers ? "following_id" : "follower_id", userId);
    if (links.error) throw links.error;

    const people = await fetchProfiles(links.data.map(row => row[wanted]));
    const mine = await supabaseClient.from("follows")
      .select("following_id").eq("follower_id", currentUser.id);
    if (mine.error) throw mine.error;

    const followed = new Set(mine.data.map(row => row.following_id));
    panelBody.innerHTML = people.size
      ? [...people.values()].map(person => memberRow(person, followed)).join("")
      : note(followers ? "Aucun abonné pour le moment." : "Aucun abonnement pour le moment.");
  } catch (error) {
    panelBody.innerHTML = note("Chargement impossible : " + error.message);
  }
}

document.addEventListener("click", event => {
  const person = event.target.closest("[data-profile]");
  if (person) return openProfile(person.dataset.profile);

  const list = event.target.closest("[data-list]");
  if (list) openList(list.dataset.user, list.dataset.list);
});

[["profileFollowersCount", "followers"], ["profileFollowingCount", "following"]].forEach(([id, kind]) => {
  const stat = document.getElementById(id)?.parentElement;
  if (!stat) return;
  stat.style.cursor = "pointer";
  stat.addEventListener("click", () => openList(currentUser?.id, kind));
});

panelBody.addEventListener("click", handlePostActions);
const commentsBox = document.getElementById("commentsModal");
if (commentsBox) commentsBox.style.zIndex = "950";


async function toggleFollow(button) {
  button.disabled = true;
  const followed = Boolean(button.dataset.followed);
  const table = supabaseClient.from("follows");

  const { error } = followed
    ? await table.delete().eq("follower_id", currentUser.id).eq("following_id", button.dataset.follow)
    : await table.insert({ follower_id: currentUser.id, following_id: button.dataset.follow });

  button.disabled = false;

  if (error && error.code !== "23505") {
    alert("Action impossible : " + error.message);
    return;
  }

  button.dataset.followed = followed ? "" : "1";
  button.textContent = followed ? "S'abonner" : "Abonné ✓";
  await loadCounts();
  if (memberId) await openProfile(memberId);
}


// =================================
// NOTIFICATIONS
// =================================

function setBadge(count) {
  const button = document.getElementById("notificationBtn");
  if (!button) return;
  button.textContent = count ? "♧ " + count : "♧";
}

async function loadBadge() {
  if (!currentUser || !profileSettings.notifications) return setBadge(0);

  const { count } = await supabaseClient
    .from("notifications")
    .select("*", { count: "exact", head: true })
    .eq("recipient_id", currentUser.id)
    .eq("is_read", false);
  setBadge(count || 0);
}

async function openNotifications() {
  if (!currentUser) return;
  if (!profileSettings.notifications) {
    alert("Les notifications sont désactivées dans tes paramètres.");
    return;
  }

  openPanel("Notifications", note("Chargement..."));

  try {
    const { data, error } = await supabaseClient
      .from("notifications")
      .select("actor_id, type, is_read, created_at")
      .eq("recipient_id", currentUser.id)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw error;

    const actors = await fetchProfiles(data.map(row => row.actor_id).filter(Boolean));
    const labels = {
      like: "a aimé ta publication",
      comment: "a commenté ta publication",
      follow: "s'est abonné à toi",
      story: "a publié une story"
    };

    const muted = mutedKinds();
    const rows = data.filter(row => !muted.includes(row.type));
    panelBody.innerHTML = rows.length ? rows.map(row => {
      const actor = actors.get(row.actor_id);
      const name = actor?.full_name || "Un membre";
      return `
        <div data-profile="${row.actor_id || ""}" style="cursor:pointer;display:flex;gap:10px;padding:10px;border-radius:12px;background:${row.is_read ? "transparent" : "#1d1a2b"}">
          ${smallAvatar(actor?.avatar_url, name)}
          <div><strong>${escapeHTML(name)}</strong> ${labels[row.type] || ""}<br><small>${formatTime(row.created_at)}</small></div>
        </div>`;
    }).join("") : note("Aucune notification pour le moment.");

    await supabaseClient.from("notifications")
      .update({ is_read: true })
      .eq("recipient_id", currentUser.id)
      .eq("is_read", false);
    setBadge(0);
  } catch (error) {
    panelBody.innerHTML = note("Chargement impossible : " + error.message);
  }
}


// =================================
// STORIES (24 HEURES)
// =================================

async function loadStories() {
  if (!currentUser) return;

  try {
    const { data, error } = await supabaseClient
      .from("stories")
      .select("id, user_id, media_url, created_at")
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: true });
    if (error) throw error;

    const authors = await fetchProfiles(data.map(row => row.user_id));
    activeStories = data.map(row => ({
      ...row,
      name: authors.get(row.user_id)?.full_name || "Membre",
      photo: authors.get(row.user_id)?.avatar_url || ""
    }));
  } catch (error) {
    console.error(error);
  }
  renderStories();
}

const storyInput = document.createElement("input");
storyInput.type = "file";
storyInput.accept = "image/*";
storyInput.id = "storyInput";
storyInput.hidden = true;
document.body.appendChild(storyInput);

storyInput.addEventListener("change", async () => {
  const file = storyInput.files[0];
  storyInput.value = "";
  if (!file || !currentUser) return;

  if (!file.type.startsWith("image/") || file.size > 10 * 1024 * 1024) {
    alert("Choisis une image de moins de 10 Mo.");
    return;
  }

  let uploaded = null;
  try {
    closePanel();
    uploaded = await uploadImage("stories", file, 1600);
    const { error } = await supabaseClient.from("stories").insert({
      user_id: currentUser.id,
      media_url: uploaded.url,
      expires_at: new Date(Date.now() + 86400000).toISOString()
    });
    if (error) throw error;
    await loadStories();
    alert("Story publiée pour 24 heures !");
  } catch (error) {
    if (uploaded) await supabaseClient.storage.from("stories").remove([uploaded.path]);
    alert("Story impossible : " + error.message);
  }
});

function showStory(userId, index) {
  const rows = activeStories.filter(story => story.user_id === userId);
  const story = rows[index];
  if (!story) return closePanel();
  const own = userId === currentUser?.id;

  openPanel(`${story.name} · ${formatTime(story.created_at)}`, `
    <img src="${escapeHTML(story.media_url)}" alt="Story" style="width:100%;max-height:70vh;object-fit:contain">
    <div style="display:flex;gap:10px;justify-content:center;margin-top:12px">
      ${index + 1 < rows.length ? `<button id="storyNext" style="${actionStyle}">Suivante</button>` : ""}
      ${own ? `<button id="storyAdd" style="${actionStyle}">Ajouter</button>
               <button id="storyDelete" style="${actionStyle}">Supprimer</button>` : ""}
    </div>`);

  if (!own) {
    const title = panel.querySelector("#panelTitle");
    title.dataset.profile = userId;
    title.style.cursor = "pointer";
  }

  panelBody.querySelector("#storyNext")?.addEventListener("click", () => showStory(userId, index + 1));
  panelBody.querySelector("#storyAdd")?.addEventListener("click", () => storyInput.click());
  panelBody.querySelector("#storyDelete")?.addEventListener("click", async () => {
    if (!confirm("Supprimer cette story ?")) return;
    const { error } = await supabaseClient.from("stories").delete().eq("id", story.id);
    if (error) return alert("Suppression impossible : " + error.message);
    const path = story.media_url.split("/object/public/stories/")[1];
    if (path) await supabaseClient.storage.from("stories").remove([path]);
    closePanel();
    await loadStories();
  });
}

document.getElementById("storiesList")?.addEventListener("click", event => {
  const item = event.target.closest("[data-story]");
  if (!item || !currentUser) return;
  const id = item.dataset.story;
  if (activeStories.some(story => story.user_id === id)) showStory(id, 0);
  else if (id === currentUser.id) storyInput.click();
});

panelBody.addEventListener("click", event => {
  const button = event.target.closest("[data-follow]");
  if (button) toggleFollow(button);
});

document.getElementById("searchBtn")?.addEventListener("click", openFriends);
document.getElementById("notificationBtn")?.addEventListener("click", openNotifications);

// Actualisation régulière des alertes
setInterval(() => {
  if (currentUser && !document.hidden) loadBadge();
}, 60000);


// =================================
// MODÉRATION
// =================================

const reportsBtn = document.createElement("button");
reportsBtn.type = "button";
reportsBtn.className = "settings-action-btn";
reportsBtn.hidden = true;
reportsBtn.style.cssText = "margin-top:10px";
reportsBtn.textContent = "🛡️ Signalements (administrateur)";
document.getElementById("settingsLogoutBtn")?.before(reportsBtn);
reportsBtn.addEventListener("click", () => {
  closeSettings();
  openReports();
});

async function openReports() {
  openPanel("Signalements", `<div id="reportList">${note("Chargement...")}</div>`);
  panelReload = openReports;
  const list = panelBody.querySelector("#reportList");

  try {
    const reports = await supabaseClient.from("reports").select("post_id");
    if (reports.error) throw reports.error;

    const ids = [...new Set(reports.data.map(row => row.post_id))];
    if (!ids.length) {
      list.innerHTML = note("Aucun signalement.");
      return;
    }

    const { data, error } = await supabaseClient.from("posts").select(POST_FIELDS).in("id", ids);
    if (error) throw error;

    const authors = await fetchProfiles(data.map(row => row.user_id));
    memberPosts = data.map(row => toPost(row, authors, currentUser.id));
    list.innerHTML = memberPosts.map(post => `
      ${createPostHTML(post)}
      <button data-dismiss="${post.id}" style="${actionStyle};margin-bottom:20px">Ignorer (${reports.data.filter(row => row.post_id === post.id).length} signalement(s))</button>
    `).join("");
  } catch (error) {
    list.innerHTML = note("Chargement impossible : " + error.message);
  }
}

panelBody.addEventListener("click", async event => {
  const button = event.target.closest("[data-dismiss]");
  if (!button) return;
  const { error } = await supabaseClient.from("reports").delete().eq("post_id", button.dataset.dismiss);
  if (error) return alert("Action impossible : " + error.message);
  await openReports();
});

commentsList?.addEventListener("click", async event => {
  const button = event.target.closest("[data-delete-comment]");
  if (!button || !confirm("Supprimer ce commentaire ?")) return;
  const { error } = await supabaseClient.from("comments").delete().eq("id", button.dataset.deleteComment);
  if (error) return alert("Suppression impossible : " + error.message);
  await renderComments();
  await loadPosts();
});

// Efface les fichiers des stories expirées (les siennes, ou toutes pour l'administrateur)
async function cleanExpiredStories() {
  if (!currentUser) return;

  let query = supabaseClient.from("stories")
    .select("id, media_url")
    .lt("expires_at", new Date().toISOString())
    .limit(100);
  if (!profile.isAdmin) query = query.eq("user_id", currentUser.id);

  const { data, error } = await query;
  if (error || !data.length) return;

  const paths = data.map(row => row.media_url.split("/object/public/stories/")[1]).filter(Boolean);
  const removed = await supabaseClient.storage.from("stories").remove(paths);
  if (removed.error) return;

  await supabaseClient.from("stories").delete().in("id", data.map(row => row.id));
}


// =================================
// INITIALISATION
// =================================

renderStories();
renderPosts();
renderProfile();
showSettingsValues();
updateVerificationButton();
showPage("home");

 
// =============================================
// DREAMLIFE - AUTHENTIFICATION SUPABASE
// GOOGLE + EMAIL + MOT DE PASSE
// =============================================

const SUPABASE_URL = "https://ewwrdwafbtmzumiymnha.supabase.co";

const SUPABASE_PUBLISHABLE_KEY =
  "sb_publishable_vroPworLeiySLFbze8R2Gg_lYTitgsA";

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

// Éléments de connexion
const authSection = document.getElementById("authSection");
const googleLoginBtn = document.getElementById("googleLoginBtn");
const emailLoginForm = document.getElementById("emailLoginForm");
const authEmail = document.getElementById("authEmail");
const authPassword = document.getElementById("authPassword");
const authMessage = document.getElementById("authMessage");
const showSignupBtn = document.getElementById("showSignupBtn");
const emailLoginBtn = document.getElementById("emailLoginBtn");

let signupMode = false;

// =============================================
// STYLE DE LA PAGE DE CONNEXION
// =============================================

const authStyle = document.createElement("style");

authStyle.textContent = `
.auth-section {
  position: fixed;
  inset: 0;
  z-index: 99999;
  overflow-y: auto;
  background: #080b19;
  color: white;
  padding: 35px 18px;
  box-sizing: border-box;
}

.auth-section[hidden] {
  display: none !important;
}

.auth-container {
  width: 100%;
  max-width: 430px;
  margin: 30px auto;
}

.auth-brand {
  text-align: center;
  margin-bottom: 30px;
}

.auth-brand .brand-icon {
  font-size: 45px;
  color: #568cff;
}

.auth-brand h1 {
  font-size: 30px;
  margin: 8px 0;
}

.auth-brand p,
.auth-description,
.auth-footer {
  color: #a8afc5;
}

.auth-card {
  background: #11182b;
  border: 1px solid #26314b;
  border-radius: 20px;
  padding: 25px 20px;
}

.auth-card h2 {
  font-size: 23px;
  margin-top: 0;
}

.auth-card label {
  display: block;
  margin: 18px 0 8px;
  color: #dce3f5;
}

.auth-card input {
  width: 100%;
  box-sizing: border-box;
  padding: 14px;
  border-radius: 10px;
  border: 1px solid #34415f;
  background: #0b1020;
  color: white;
  outline: none;
}

.auth-card input:focus {
  border-color: #568cff;
}

.google-login-btn,
#emailLoginBtn {
  width: 100%;
  min-height: 49px;
  border: none;
  border-radius: 11px;
  font-weight: 700;
  cursor: pointer;
  margin-top: 18px;
}

.google-login-btn {
  background: white;
  color: #222;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
}

#emailLoginBtn {
  background: linear-gradient(110deg,#287cff,#7555ff);
  color: white;
}

.auth-divider {
  display: flex;
  align-items: center;
  gap: 10px;
  color: #929bb3;
  font-size: 12px;
  margin: 24px 0;
}

.auth-divider::before,
.auth-divider::after {
  content: "";
  flex: 1;
  height: 1px;
  background: #303b55;
}

.auth-switch-btn {
  display: block;
  width: 100%;
  border: none;
  background: transparent;
  color: #7fa9ff;
  padding: 18px 5px 5px;
  font-weight: 700;
  cursor: pointer;
}

.auth-message {
  color: #a9c6ff;
  text-align: center;
  font-size: 13px;
  line-height: 1.5;
}

.auth-footer {
  text-align: center;
  font-size: 12px;
  margin-top: 22px;
}

.auth-logout-btn {
  border: 1px solid #34415f;
  color: white;
  background: #18223a;
  border-radius: 9px;
  padding: 8px 12px;
  cursor: pointer;
}
`;

document.head.appendChild(authStyle);

// =============================================
// AFFICHER OU MASQUER L'APPLICATION
// =============================================

function showAuthenticatedApp(isConnected) {
  const header = document.querySelector(".topbar");
  const main = document.getElementById("mainContent");
  const navigation = document.querySelector(".bottom-nav");

  if (authSection) {
    authSection.hidden = isConnected;
  }

  if (header) header.hidden = !isConnected;
  if (main) main.hidden = !isConnected;
  if (navigation) navigation.hidden = !isConnected;
}

// =============================================
// MESSAGES
// =============================================

function showAuthMessage(message) {
  if (authMessage) {
    authMessage.textContent = message;
  }
}

// =============================================
// CONNEXION AVEC GOOGLE
// =============================================

googleLoginBtn?.addEventListener("click", async () => {
  showAuthMessage("Ouverture de Google...");

  googleLoginBtn.disabled = true;

  try {
    const { error } = await supabaseClient.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: "https://saphirio-app.github.io/DreamLife/"
      }
    });

    if (error) throw error;

  } catch (error) {
    showAuthMessage(
      "Connexion Google impossible : " + error.message
    );
    googleLoginBtn.disabled = false;
  }
});

// =============================================
// CONNEXION ET INSCRIPTION PAR EMAIL
// =============================================

showSignupBtn?.addEventListener("click", () => {
  signupMode = !signupMode;
  document.getElementById("consentBox").hidden = !signupMode;

  if (signupMode) {
    emailLoginBtn.textContent = "Créer mon compte";
    showSignupBtn.textContent = "J'ai déjà un compte : me connecter";
    showAuthMessage("Renseigne ton adresse e-mail et crée un mot de passe.");
  } else {
    emailLoginBtn.textContent = "Se connecter";
    showSignupBtn.textContent = "Créer un compte DreamLife";
    showAuthMessage("");
  }
});

emailLoginForm?.addEventListener("submit", async event => {
  event.preventDefault();

  const email = authEmail.value.trim();
  const password = authPassword.value;

  if (!email || !password) {
    showAuthMessage("Remplis tous les champs.");
    return;
  }

  if (signupMode && !document.getElementById("consentCheck").checked) {
    showAuthMessage("Coche la case pour accepter les conditions.");
    return;
  }

  emailLoginBtn.disabled = true;
  showAuthMessage("Connexion en cours...");

  try {
    if (signupMode) {
      const { data, error } =
        await supabaseClient.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo:
              "https://saphirio-app.github.io/DreamLife/"
          }
        });

      if (error) throw error;

      if (data.session) {
        showAuthMessage("Compte créé avec succès !");
      } else {
        showAuthMessage(
          "Compte créé ! Consulte ta boîte e-mail pour confirmer ton adresse avant de te connecter."
        );
      }

    } else {
      const { error } =
        await supabaseClient.auth.signInWithPassword({
          email,
          password
        });

      if (error) throw error;
    }

  } catch (error) {
    showAuthMessage(error.message);
  } finally {
    emailLoginBtn.disabled = false;
  }
});

// =============================================
// BOUTON DE DÉCONNEXION
// =============================================

const logoutBtn = document.createElement("button");

logoutBtn.type = "button";
logoutBtn.textContent = "Déconnexion";
logoutBtn.className = "auth-logout-btn";
logoutBtn.style.marginLeft = "8px";

document.querySelector(".top-actions")?.appendChild(logoutBtn);

logoutBtn.addEventListener("click", async () => {
  const confirmed = confirm("Veux-tu vraiment te déconnecter de DreamLife ?");

  if (!confirmed) return;

  const { error } = await supabaseClient.auth.signOut();

  if (error) {
    alert("Impossible de se déconnecter : " + error.message);
  }
});

// =============================================
// SESSION ET UTILISATEUR CONNECTÉ
// =============================================

async function loadProfile(user) {
  const read = () => supabaseClient
    .from("profiles").select("*").eq("id", user.id).maybeSingle();

  let { data, error } = await read();
  if (error) throw error;

  if (!data) {
    const meta = user.user_metadata || {};
    const created = await supabaseClient.from("profiles").insert({
      id: user.id,
      username: "membre_" + user.id.replace(/-/g, "").slice(0, 10),
      full_name: meta.full_name || meta.name || "Nouveau membre",
      bio: ""
    });
    if (created.error && created.error.code !== "23505") throw created.error;

    ({ data, error } = await read());
    if (error) throw error;
  }

  if (!data || currentUser?.id !== user.id) return;
  applyProfile(data);

  await loadCounts();
}

async function loadCounts() {
  const userId = currentUser?.id;
  if (!userId) return;

  const count = column => supabaseClient
    .from("follows")
    .select("*", { count: "exact", head: true })
    .eq(column, userId);

  const [followers, following] = await Promise.all([
    count("following_id"), count("follower_id")
  ]);
  if (currentUser?.id !== userId) return;
  profile.followers = followers.count || 0;
  profile.following = following.count || 0;
  renderProfile();
}

function handleSession(session) {
  const user = session?.user || null;
  showAuthenticatedApp(Boolean(user));
  if (googleLoginBtn) googleLoginBtn.disabled = false;

  if (user?.id === currentUser?.id) return;

  currentUser = user;
  activeStories = [];
  profileSettings = { ...defaultSettings };
  reportsBtn.hidden = true;
  verificationStatus = null;
  const badge = document.getElementById("profileVerifiedBadge");
  if (badge) badge.hidden = true;
  closeSettings();
  closePanel();
  setBadge(0);
  profile = { ...defaultProfile };
  posts = [];
  feedMessage = "Chargement des publications...";
  closeComments();
  resetComposer();
  renderProfile();
  renderStories();
  renderPosts();
  showPage("home");

  if (!user) return;

  // Différé : Supabase déconseille d'appeler la base dans ce gestionnaire
  setTimeout(async () => {
    try {
      await loadProfile(user);
      await loadAccount();
    } catch (error) {
      console.error(error);
      alert("Le profil n'a pas pu être chargé : " + error.message);
    }
    await Promise.all([loadPosts(), loadStories(), loadBadge()]);
    await cleanExpiredStories();
    await openSharedProfile();
  }, 0);
}

showAuthenticatedApp(false);
supabaseClient.auth.onAuthStateChange((event, session) => handleSession(session));


// =================================
// FONCTIONNALITÉS DU MENU ⋮
// =================================

function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch (error) { return fallback; }
}

function store(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch (error) { console.error(error); }
}

function savedIds() {
  return currentUser ? read("dl_saved_" + currentUser.id, []) : [];
}

const extraStyle = document.createElement("style");
extraStyle.textContent = `
.verification-free-text{display:none!important}
.profile-more-dropdown{position:fixed!important;top:auto!important;right:12px!important;bottom:90px!important;width:290px!important;max-height:65vh;overflow-y:auto;z-index:700!important}
html.light{--bg:#f4f4f7;--surface:#ffffff;--surface2:#ececf1;--text:#16161c;--muted:#5c5c68;--border:#dcdce3}
html.light .topbar{background:rgba(255,255,255,0.94)}
html.light .story-item:first-child .story-avatar{border:2px solid #dcdce3}
html.light .story-plus{border:2px solid #dcdce3}
html.light .stories-section h2{color:#16161c}
html.light .composer input{color:#16161c}
html.light .post-card{background:#ffffff;border:1px solid #dcdce3}
html.light .post-user strong{color:#16161c}
html.light .post-user span{color:#5c5c68}
html.light .post-content{color:#16161c}
html.light .post-text{color:#16161c}
html.light .post-stats{color:#5c5c68;border-bottom:1px solid #dcdce3}
html.light .post-actions button{color:#16161c}
html.light .profile-avatar span{color:#16161c}
html.light .profile-name-line h2{color:#16161c}
html.light #profileBio{color:#16161c}
html.light .profile-stat strong{color:#16161c}
html.light .profile-more-trigger{background:#f1f1f5;border:1px solid #dcdce3;color:#16161c}
html.light .profile-more-trigger:hover{background:#f1f1f5}
html.light .profile-more-dropdown{background:#f1f1f5;border:1px solid #dcdce3}
html.light .profile-menu-option{color:#16161c}
html.light .profile-menu-option:hover{background:#f1f1f5}
html.light .verification-free-text{color:#5c5c68}
html.light .verification-box{background:#ffffff;border:1px solid #dcdce3;color:#16161c}
html.light .verification-header button{background:#f1f1f5;color:#16161c}
html.light .verification-intro p{color:#16161c}
html.light #verificationForm label{color:#16161c}
html.light #verificationForm input,html.light #verificationForm textarea{background:#f1f1f5;color:#16161c;border:1px solid #dcdce3}
html.light #verificationForm input::placeholder,html.light #verificationForm textarea::placeholder{color:#5c5c68}
html.light .verification-notice p{color:#5c5c68}
html.light .comments-box{background:#ffffff;color:#16161c}
html.light .comments-header{border-bottom:1px solid #dcdce3}
html.light .comments-header button{color:#16161c}
html.light .comment-item{background:#f1f1f5}
html.light .comment-item p{color:#16161c}
html.light .comment-input-area{border-top:1px solid #dcdce3}
html.light .comment-input-area input{background:#f1f1f5;border:1px solid #dcdce3;color:#16161c}
html.light .bottom-nav{background:rgba(255,255,255,0.97)}
html.light .profile-settings-box,html.light .verification-box{background:#ffffff;color:#16161c}
html.light .profile-settings-header button,html.light .verification-header button{color:#16161c}
html.light .settings-group{background:#f1f1f5}
html.light .settings-action-btn,html.light .settings-toggle-row{color:#16161c}
html.light .settings-toggle-row small{color:#5c5c68}
html.light .settings-logout{background:#f1f1f5}
html.light body{background:#f4f4f7;color:#16161c}
html.light .more-btn{background:none;border:0}
html.light #socialPanel{background:#f4f4f7!important;color:#16161c!important}
html.light #socialPanel #panelClose,html.light #socialPanel [data-list]{color:#16161c!important}
html.light #socialPanel [style*="#1d1a2b"]{background:#e8e2ff!important}
html.light #socialPanel input,html.light #verificationForm input,html.light #verificationForm textarea{border:1px solid #dcdce3!important;background:#fff;color:#16161c}
html.saver .post-image{filter:blur(18px);max-height:180px;cursor:pointer}
html.saver .post-image.shown{filter:none;max-height:none}
`;
document.head.appendChild(extraStyle);

function applyDisplayPrefs() {
  document.documentElement.classList.toggle("light", read("dl_light", false));
  document.documentElement.classList.toggle("saver", read("dl_saver", false));
  const size = read("dl_size", read("dl_big", false) ? "grand" : "moyen");
  document.body.style.zoom = { petit: "0.9", grand: "1.15" }[size] || "";
  document.getElementById("textSize").value = size;
  document.getElementById("defaultComments").checked = read("dl_comments", true);
  menuItems.forEach(([button, label]) => {
    button.lastChild.textContent = typeof label === "function" ? label() : label;
  });
}

const menuItems = [];
const dropdown = document.querySelector(".profile-more-dropdown");

function addMenu(icon, label, action) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "profile-menu-option";
  button.innerHTML = `<span>${icon}</span>`;
  button.appendChild(document.createTextNode(""));
  button.addEventListener("click", () => {
    closeProfileMoreMenu();
    action();
  });
  dropdown?.appendChild(button);
  menuItems.push([button, label]);
}

function toggle(key) {
  store(key, !read(key, false));
  applyDisplayPrefs();
}

document.getElementById("textSize")?.addEventListener("change", event => {
  store("dl_size", event.target.value);
  applyDisplayPrefs();
});
document.getElementById("defaultComments")?.addEventListener("change", event => {
  store("dl_comments", event.target.checked);
});

const textPage = (title, lines) => openPanel(title,
  lines.map(line => `<p style="margin:12px 0;line-height:1.5">${line}</p>`).join(""));

async function openSaved() {
  openPanel("Publications enregistrées", `<div id="savedList">${note("Chargement...")}</div>`);
  panelReload = openSaved;
  const list = panelBody.querySelector("#savedList");
  const ids = savedIds();
  if (!ids.length) {
    list.innerHTML = note("Aucune publication enregistrée. Touche ☆ sous une publication.");
    return;
  }
  const { data, error } = await supabaseClient.from("posts").select(POST_FIELDS).in("id", ids);
  if (error) {
    list.innerHTML = note("Chargement impossible : " + error.message);
    return;
  }
  const authors = await fetchProfiles(data.map(row => row.user_id));
  memberPosts = data.map(row => toPost(row, authors, currentUser.id));
  list.innerHTML = memberPosts.length
    ? memberPosts.map(createPostHTML).join("")
    : note("Ces publications n'existent plus.");
}

async function myPosts() {
  const { data, error } = await supabaseClient.from("posts")
    .select(POST_FIELDS).eq("user_id", currentUser.id)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

async function openStats() {
  openPanel("Mes statistiques", note("Chargement..."));
  try {
    const mine = await myPosts();
    const ids = mine.map(post => post.id);
    const rows = async (table, fields, column, values) => {
      const { data, error } = await supabaseClient.from(table).select(fields).in(column, values).limit(1000);
      return error ? null : data;
    };
    const [likes, comments, views, follows] = await Promise.all([
      rows("post_likes", "post_id, created_at", "post_id", ids),
      rows("comments", "post_id, created_at", "post_id", ids),
      rows("post_views", "post_id, created_at", "post_id", ids.map(String)),
      rows("follows", "created_at", "following_id", [currentUser.id])
    ]);
    drawStats({ mine, likes, comments, views, follows, tab: "compte", days: 7, post: null });
  } catch (error) {
    panelBody.innerHTML = note("Chargement impossible : " + error.message);
  }
}

function drawStats(st) {
  const hours = st.days * 24;
  const recent = date => !st.days || Date.now() - new Date(date) <= hours * 36e5;
  const ofPost = (list, post) => list.filter(row => String(row.post_id) === String(post.id));
  // Sans date sur les réactions, on compte celles des publications de la période
  const count = (list, key, post) => {
    if (list) return ofPost(list, post).filter(row => recent(row.created_at)).length;
    return post && key && (st.post || recent(post.created_at)) ? post[key].length : 0;
  };
  const figures = post => ({
    views: st.views ? count(st.views, null, post) : null,
    likes: count(st.likes, "post_likes", post),
    comments: count(st.comments, "comments", post)
  });
  const list = st.post ? [st.post] : st.mine;
  const total = key => list.reduce((sum, post) => sum + (figures(post)[key] || 0), 0);
  const views = total("views"), likes = total("likes"), comments = total("comments");
  const box = "background:rgba(127,127,127,.14);border-radius:14px;padding:13px";
  const card = (label, value) => `<div style="${box}"><strong style="font-size:22px">${value}</strong><br><small>${label}</small></div>`;
  const chip = (name, value, label) => `<button type="button" data-${name}="${value}" style="flex:1;border:0;border-radius:18px;padding:9px 4px;color:inherit;background:${String(st[name]) === String(value) ? "#2563eb;color:#fff" : "rgba(127,127,127,.18)"}">${label}</button>`;
  const title = post => escapeHTML((post.content || "Photo").slice(0, 60));

  // Graphique : réactions et vues réparties sur la période
  const dated = [st.views, st.likes, st.comments].filter(Boolean).flat()
    .filter(row => list.some(post => String(post.id) === String(row.post_id)) && recent(row.created_at));
  const steps = st.days === 1 ? 8 : st.days === 7 ? 7 : 10;
  const span = hours * 36e5 / steps;
  const bars = st.days ? Array.from({ length: steps }, (_, i) =>
    dated.filter(row => steps - 1 - Math.floor((Date.now() - new Date(row.created_at)) / span) === i).length) : [];
  const max = Math.max(1, ...bars);

  let body = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
    ${card("Vues", st.views ? views : "—")}${card("J’aime", likes)}
    ${card("Commentaires", comments)}${card("Taux d’engagement", views ? Math.min(100, Math.round((likes + comments) / views * 100)) + " %" : "—")}</div>`;
  if (st.days) body += `<h4>Activité</h4><div style="${box};display:flex;align-items:flex-end;gap:5px;height:90px">
    ${bars.map(n => `<div style="flex:1;border-radius:4px;background:#2563eb;height:${Math.max(3, n / max * 80)}px"></div>`).join("")}</div>
    <small>De « il y a ${st.days === 1 ? "24 h" : st.days + " jours"} » à maintenant</small>`;

  if (st.tab === "publications" && !st.post) {
    body = st.mine.length ? st.mine.map(post => {
      const f = figures(post);
      return `<button type="button" data-statpost="${post.id}" style="${box};display:block;width:100%;text-align:left;border:0;color:inherit;margin-bottom:8px">
        ${title(post)}<br><small>${f.views ?? "—"} vues · ${f.likes} j’aime · ${f.comments} commentaires ›</small></button>`;
    }).join("") : note("Aucune publication.");
  }
  if (st.tab === "abonnes") {
    const gained = st.follows?.filter(row => recent(row.created_at)).length;
    body = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">${card("Abonnés", profile.followers)}
      ${card("Nouveaux sur la période", gained ?? "—")}${card("Abonnements", profile.following)}</div>`;
  }

  panelBody.innerHTML = (st.post
    ? `<button type="button" data-back="1" style="border:0;background:none;color:#2563eb;padding:6px 0">‹ Toutes les publications</button><p>${title(st.post)}</p>`
    : `<div style="display:flex;gap:6px">${chip("tab", "compte", "Compte")}${chip("tab", "publications", "Publications")}${chip("tab", "abonnes", "Abonnés")}</div>`)
    + `<div style="display:flex;gap:6px;margin:10px 0">${chip("days", 1, "24 h")}${chip("days", 7, "7 j")}${chip("days", 30, "30 j")}${chip("days", 0, "Tout")}</div>` + body;

  panelBody.querySelectorAll("button").forEach(button => button.addEventListener("click", () => {
    const { tab, days, statpost: post, back } = button.dataset;
    if (tab) st.tab = tab;
    if (days !== undefined) st.days = Number(days);
    if (post) st.post = st.mine.find(item => String(item.id) === post);
    if (back) st.post = null;
    drawStats(st);
  }));
}

// Une vue : publication d'un autre membre visible à moitié à l'écran
const viewed = new Set();
const viewObserver = new IntersectionObserver(entries => entries.forEach(entry => {
  const id = entry.target.dataset.viewId;
  const post = posts.find(item => String(item.id) === id);
  if (!entry.isIntersecting || !currentUser || !post || post.isOwn || viewed.has(id)) return;
  viewed.add(id);
  supabaseClient.from("post_views").upsert({ post_id: id, user_id: currentUser.id },
    { onConflict: "post_id,user_id", ignoreDuplicates: true }).then(() => {});
}), { threshold: 0.5 });

async function openGallery() {
  openPanel("Mes photos", note("Chargement..."));
  try {
    const photos = (await myPosts()).filter(post => post.image_url);
    panelBody.innerHTML = photos.length
      ? `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px">${photos.map(post =>
          `<a href="${escapeHTML(post.image_url)}" target="_blank" rel="noopener"><img src="${escapeHTML(post.image_url)}" alt="Ma photo" style="width:100%;aspect-ratio:1;object-fit:cover"></a>`).join("")}</div>`
      : note("Aucune photo publiée pour le moment.");
  } catch (error) {
    panelBody.innerHTML = note("Chargement impossible : " + error.message);
  }
}

function openPassword() {
  openPanel("Mot de passe", `
    <input id="newPassword" type="password" placeholder="Nouveau mot de passe (6 caractères minimum)" style="width:100%;box-sizing:border-box;padding:12px;border-radius:12px;border:0">
    <button id="savePassword" style="${actionStyle};margin-top:12px">Enregistrer</button>`);
  panelBody.querySelector("#savePassword").addEventListener("click", async () => {
    const password = panelBody.querySelector("#newPassword").value;
    if (password.length < 6) return alert("6 caractères minimum.");
    const { error } = await supabaseClient.auth.updateUser({ password });
    if (error) return alert("Changement impossible : " + error.message);
    closePanel();
    alert("Mot de passe enregistré.");
  });
}

async function downloadData() {
  const [posts, comments] = await Promise.all([
    supabaseClient.from("posts").select("content, image_url, created_at").eq("user_id", currentUser.id),
    supabaseClient.from("comments").select("content, created_at").eq("user_id", currentUser.id)
  ]);
  if (posts.error || comments.error) return alert("Téléchargement impossible.");
  const file = new Blob([JSON.stringify({
    profil: { nom: profile.name, pseudo: profile.username, bio: profile.bio },
    publications: posts.data,
    commentaires: comments.data
  }, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = "mes-donnees-dreamlife.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

addMenu("🌓", () => read("dl_light", false) ? "Mode nuit" : "Mode clair", () => toggle("dl_light"));
addMenu("🔠", "Taille du texte", openTextSize);
addMenu("📶", () => read("dl_saver", false) ? "Désactiver l'économie de données" : "Économie de données", () => toggle("dl_saver"));
addMenu("★", "Publications enregistrées", openSaved);
addMenu("📊", "Mes statistiques", openStats);
addMenu("🖼️", "Mes photos", openGallery);
addMenu("🔑", "Changer le mot de passe", openPassword);
addMenu("⬇️", "Télécharger mes données", downloadData);
addMenu("📜", "Règles de la communauté", () => textPage("Règles de la communauté", [
  "Respecte les autres : pas d'insultes, de harcèlement ni de menaces.",
  "Publie tes propres photos, ou des photos que tu as le droit de partager.",
  "Pas de contenu violent, sexuel ou trompeur.",
  "Touche ⚑ pour signaler une publication. L'administrateur peut la supprimer."
]));
addMenu("❓", "Aide", () => textPage("Aide", [
  "<strong>Publier</strong> : bouton + en bas de l'écran.",
  "<strong>Trouver un membre</strong> : bouton Amis.",
  "<strong>Voir un profil</strong> : touche le nom de la personne.",
  "<strong>Enregistrer une publication</strong> : bouton ☆.",
  "<strong>Story</strong> : « Votre story » en haut de l'accueil, visible 24 heures."
]));

panelBody.addEventListener("click", event => {
  if (event.target.classList.contains("post-image")) event.target.classList.add("shown");
});
postsList?.addEventListener("click", event => {
  if (event.target.classList.contains("post-image")) event.target.classList.add("shown");
});

applyDisplayPrefs();

// Ouvre le profil indiqué dans un lien partagé (?u=pseudo)
let sharedName = new URLSearchParams(window.location.search).get("u");
async function openSharedProfile() {
  if (!sharedName || !currentUser) return;
  const username = sharedName;
  sharedName = null;
  const { data } = await supabaseClient.from("profiles")
    .select("id").eq("username", username).maybeSingle();
  if (data) openProfile(data.id);
}


// =================================
// MENU ⋯ DES PUBLICATIONS
// =================================

const postStyle = document.createElement("style");
postStyle.textContent = `
.dl-post .post-image{width:calc(100% + 32px);max-width:none;margin:12px -16px;border-radius:0;max-height:520px}
.dl-post .post-text{margin:12px 0}
.dl-more{background:none;border:0;color:inherit;font-size:26px;line-height:1;padding:4px 8px}
.dl-actions{display:flex;align-items:center;gap:20px;padding-top:8px}
.dl-actions button{display:flex;align-items:center;gap:6px;background:none;border:0;padding:4px 0;color:inherit;font-size:14px;font-weight:600}
.dl-actions .dl-liked{color:#e1306c}
.dl-actions .dl-save{margin-left:auto}
#postSheet{position:fixed;inset:0;z-index:940;display:flex;align-items:flex-end;background:rgba(0,0,0,.6)}
#postSheet[hidden]{display:none}
#postSheet>div{width:100%;max-height:80vh;overflow-y:auto;padding:10px 12px 24px;border-radius:22px 22px 0 0;background:#1d1d28;color:#fff}
#postSheet button{display:block;width:100%;text-align:left;padding:14px 10px;background:none;border:0;color:inherit;font-size:16px}
#postSheet button.danger{color:#ff5c7a}
html.light #postSheet>div{background:#fff;color:#16161c}
`;
document.head.appendChild(postStyle);

const sheet = document.createElement("div");
sheet.id = "postSheet";
sheet.hidden = true;
document.body.appendChild(sheet);
sheet.addEventListener("click", event => {
  if (event.target === sheet) sheet.hidden = true;
});

async function reloadViews() {
  await loadPosts();
}

async function updatePost(id, changes) {
  const { error } = await supabaseClient.from("posts").update(changes).eq("id", id);
  if (error) return alert("Modification impossible : " + error.message);
  await reloadViews();
}

function showSheet(actions) {
  sheet.innerHTML = "<div></div>";
  actions.forEach(action => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = action.label;
    if (action.danger) button.className = "danger";
    button.addEventListener("click", () => {
      sheet.hidden = true;
      action.run();
    });
    sheet.firstChild.appendChild(button);
  });
  sheet.hidden = false;
}

function openPostMenu(id) {
  const post = findPost(id);
  if (!post || !currentUser) return;
  const saved = savedIds().includes(id);
  const actions = [];
  const add = (label, run, danger) => actions.push({ label, run, danger });

  add(saved ? "🔖 Retirer des enregistrements" : "🔖 Enregistrer", () => {
    const list = savedIds();
    store("dl_saved_" + currentUser.id, saved ? list.filter(item => item !== id) : [id, ...list]);
    return reloadViews();
  });
  add("↗️ Partager", () => sharePost(post));
  if (post.text) add("📋 Copier le texte", async () => {
    try {
      await navigator.clipboard.writeText(post.text);
      alert("Texte copié.");
    } catch (error) {
      alert("Copie impossible sur cet appareil.");
    }
  });
  if (post.image) add("🖼️ Ouvrir la photo", () => window.open(post.image, "_blank", "noopener"));

  if (post.isOwn) {
    add("✏️ Modifier le texte", async () => {
      const text = prompt("Modifier la publication :", post.text);
      if (text === null) return;
      if (!text.trim() && !post.image) return alert("La publication ne peut pas être vide.");
      const { error } = await supabaseClient.from("posts")
        .update({ content: text.trim() }).eq("id", id);
      if (error) return alert("Modification impossible : " + error.message);
      await reloadViews();
    });
    add("👁️ Qui peut voir", () => showSheet(Object.entries(AUDIENCES).map(([value, label]) => ({
      label: label + (post.visibility === value ? " ✓" : ""),
      run: () => updatePost(id, { visibility: value })
    }))));
    add(post.allowComments ? "💬 Désactiver les commentaires" : "💬 Activer les commentaires",
      () => updatePost(id, { allow_comments: !post.allowComments }));
  } else {
    add("👤 Voir le profil", () => openProfile(post.authorId));
    add("🙈 Masquer cette publication", () => {
      store("dl_hidden_" + currentUser.id, [id, ...hiddenIds()]);
      renderPosts();
    });
    add("⚑ Signaler", () => proxy("report", id), true);
  }
  if (post.isOwn || profile.isAdmin) add("🗑️ Supprimer", () => proxy("delete", id), true);

  showSheet(actions);
}

// Réutilise le signalement et la suppression existants
function proxy(type, id) {
  const button = document.createElement("button");
  button.dataset[type] = id;
  return handlePostActions({ target: button });
}

async function sharePost(post) {
  const text = post.text || "Une publication sur DreamLife";
  const url = window.location.origin + window.location.pathname;
  try {
    if (navigator.share) await navigator.share({ title: "DreamLife", text, url });
    else {
      await navigator.clipboard.writeText(text + " " + url);
      alert("Lien copié.");
    }
  } catch (error) {
    if (error.name !== "AbortError") alert("Partage impossible.");
  }
}

document.addEventListener("click", event => {
  const button = event.target.closest("[data-menu]");
  if (button) openPostMenu(button.dataset.menu);
});

const visibilityInfo = document.querySelector("#profileVisibility")?.closest("label")?.querySelector("span");
if (visibilityInfo) {
  visibilityInfo.innerHTML = "Audience par défaut<small>Pour tes prochaines publications</small>";
  const option = document.querySelector('#profileVisibility option[value="private"]');
  if (option) option.textContent = "Amis";
}


// =================================
// FENÊTRE « NOUVELLE PUBLICATION »
// =================================

var createWindow = document.createElement("div");
createWindow.id = "createWindow";
createWindow.hidden = true;
createWindow.innerHTML = `<div>
  <div style="display:flex;justify-content:space-between;align-items:center">
    <h3 style="margin:0">Nouvelle publication</h3>
    <button type="button" id="closeCreate" aria-label="Fermer" style="background:none;border:0;color:inherit;font-size:26px">✕</button>
  </div>
</div>`;
document.body.appendChild(createWindow);

const createStyle = document.createElement("style");
createStyle.textContent = `
#createWindow{position:fixed;inset:0;z-index:850;display:flex;align-items:flex-start;background:rgba(0,0,0,.7)}
#createWindow[hidden]{display:none}
#createWindow>div{width:100%;max-height:90vh;overflow-y:auto;box-sizing:border-box;padding:16px;border-radius:0 0 22px 22px;background:#14141c;color:#fff}
#createWindow .composer{margin:12px 0}
#createWindow #photoPreview img{max-width:100%;max-height:40vh}
#createTrigger{display:block;width:100%;text-align:left;margin-bottom:14px;padding:15px 18px;border-radius:24px;border:1px solid #2a2a35;background:#19191f;color:#a5a5b0;font-size:15px}
html.light #createWindow>div{background:#fff;color:#16161c}
html.light #createTrigger{background:#fff;border-color:#dcdce3;color:#5c5c68}
`;
document.head.appendChild(createStyle);

// Le bouton discret qui remplace la zone de publication sur l'accueil
const createTrigger = document.createElement("button");
createTrigger.type = "button";
createTrigger.id = "createTrigger";
createTrigger.textContent = "Qu'est-ce que vous avez en tête ?";
feedSection?.prepend(createTrigger);

createWindow.firstElementChild.append(
  ...[composer, photoPreview].filter(Boolean)
);

function openCreate() {
  if (!currentUser) return;
  if (composer) composer.hidden = false;
  if (photoPreview) photoPreview.hidden = false;
  createWindow.hidden = false;
  postInput?.focus();
}

// Le texte et la photo restent en brouillon si on ferme la fenêtre
function closeCreate() {
  if (createWindow) createWindow.hidden = true;
}

createTrigger.addEventListener("click", openCreate);
document.getElementById("createBtn")?.addEventListener("click", openCreate);
createWindow.querySelector("#closeCreate").addEventListener("click", closeCreate);

if (createPostBtn) {
  createPostBtn.textContent = "Publier";
  createPostBtn.style.cssText = "width:auto;padding:0 16px;font-size:14px;font-weight:700";
}


// =================================
// ACCUEIL COMPACT
// =================================

const compactStyle = document.createElement("style");
compactStyle.textContent = `
#mainContent{padding-top:8px}
#storiesSection{margin-bottom:8px;background:none}
#storiesSection h2{display:none}
#storiesList{display:flex;gap:10px;padding:0;overflow-x:auto}
#storiesList .story-item{flex:none;width:54px;text-align:center;font-size:10px;line-height:1.2}
#storiesList .story-item>span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#storiesList .story-avatar{position:relative;width:46px;height:46px;margin:0 auto 2px;padding:0;font-size:14px;color:#fff}
#storiesList .story-plus{position:absolute;right:-2px;bottom:-2px;width:17px;height:17px;border-radius:50%;font-size:13px;line-height:13px;display:flex;align-items:center;justify-content:center}
#createTrigger{padding:8px 14px;margin-bottom:8px;font-size:13px}
#feedSection .section-heading{margin:0 0 6px}
#feedSection .section-heading h2{font-size:14px;margin:0}
#postsList .post-card{padding:10px 14px;margin-bottom:10px}
#postsList .post-avatar{width:36px;height:36px}
#postsList .post-text{margin:6px 0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
#postsList .post-image{width:calc(100% + 28px);margin:6px -14px;height:auto;max-height:clamp(150px, calc(100vh - 500px), 320px);object-fit:cover}
#postsList .dl-actions{padding-top:2px}
`;
document.head.appendChild(compactStyle);


// =================================
// MESSAGES PRIVÉS ENTRE AMIS
// =================================

const chatButton = document.createElement("button");
chatButton.type = "button";
chatButton.id = "chatBtn";
chatButton.setAttribute("aria-label", "Messages");
chatButton.textContent = "💬";
document.getElementById("notificationBtn")?.before(chatButton);

async function friendIds() {
  const [mine, theirs] = await Promise.all([
    supabaseClient.from("follows").select("following_id").eq("follower_id", currentUser.id),
    supabaseClient.from("follows").select("follower_id").eq("following_id", currentUser.id)
  ]);
  if (mine.error || theirs.error) throw mine.error || theirs.error;
  const followers = new Set(theirs.data.map(row => row.follower_id));
  return mine.data.map(row => row.following_id).filter(id => followers.has(id));
}

async function unreadMessages() {
  const { data } = await supabaseClient.from("messages")
    .select("user_id").eq("recipient_id", currentUser.id).eq("is_read", false);
  return data || [];
}

async function loadChatBadge() {
  if (!currentUser) return;
  const count = (await unreadMessages()).length;
  chatButton.textContent = count ? "💬 " + count : "💬";
}

async function openChats() {
  if (!currentUser) return;
  openPanel("Messages", `<div id="chatList">${note("Chargement...")}</div>`);
  const list = panelBody.querySelector("#chatList");

  try {
    const [ids, unread] = await Promise.all([friendIds(), unreadMessages()]);
    const people = await fetchProfiles(ids);
    list.innerHTML = people.size ? [...people.values()].map(person => {
      const name = person.full_name || person.username || "Membre";
      const count = unread.filter(row => row.user_id === person.id).length;
      return `
        <div data-chat="${person.id}" style="display:flex;align-items:center;gap:10px;padding:10px 0;cursor:pointer">
          ${smallAvatar(person.avatar_url, name)}
          <div style="flex:1"><strong>${escapeHTML(name)}</strong>${checkHTML(person.is_verified)}</div>
          ${count ? `<span style="${actionStyle}">${count}</span>` : ""}
        </div>`;
    }).join("") : note("Pour discuter, abonnez-vous l'un à l'autre. Cherche des membres dans Amis.");
  } catch (error) {
    list.innerHTML = note("Chargement impossible : " + error.message);
  }
}

let chatShown = "";

const chatUrls = new Map();
let replyTo = null;
function setReply(bubble) {
  const box = panelBody.querySelector("#chatReply");
  replyTo = bubble ? bubble.dataset.message : null;
  box.hidden = !bubble;
  if (!bubble) return;
  box.querySelector("span").textContent = bubble.dataset.text;
  panelBody.querySelector("#chatInput").focus();
}
async function loadChat(other) {
  const log = panelBody.querySelector(`#chatLog[data-with="${other}"]`);
  if (!log || panel.hidden) return;

  const pair = [currentUser.id, other];
  const { data, error } = await supabaseClient.from("messages")
    .select("*").in("user_id", pair).in("recipient_id", pair)
    .order("created_at", { ascending: false }).limit(100);
  if (error) {
    log.innerHTML = note("Chargement impossible : " + escapeHTML(error.message));
    return;
  }

  const signature = other + data.map(r => `${r.id}${r.pinned ? "p" : ""}${r.is_read ? "r" : ""}`).join();
  if (signature === chatShown && log.childElementCount) return;
  chatShown = signature;

  await decryptRows(other, data);
  const missing = data.map(r => r.image_path).filter(p => p && !p.endsWith(".enc") && !chatUrls.has(p));
  if (missing.length) {
    const { data: links } = await supabaseClient.storage.from("chat").createSignedUrls(missing, 86400);
    links?.forEach(l => l.signedUrl && chatUrls.set(l.path, l.signedUrl));
  }

  const known = new Set([...log.querySelectorAll("[data-message]")].map(n => n.dataset.message));
  log.innerHTML = data.length ? [...data].reverse().map(row => {
    const own = row.user_id === currentUser.id;
    const url = chatUrls.get(row.image_path);
    const body = url
      ? `<img src="${escapeHTML(url)}" alt="Photo" class="post-image" style="max-height:260px;width:100%;margin:0">`
      : `<span class="text">${escapeHTML(row.content)}</span>`;
    const source = row.reply_to && data.find(r => String(r.id) === row.reply_to);
    const quote = row.reply_to
      ? `<div class="quote" data-quote="${escapeHTML(row.reply_to)}"><b>${source ? (source.user_id === currentUser.id ? "Vous" : escapeHTML(panel.querySelector("#panelTitle").textContent)) : "Message"}</b>${source ? escapeHTML(source.content.slice(0, 90)) : "Message indisponible"}</div>`
      : "";
    return `<div class="bubble-row${own ? " own" : ""}${known.size && !known.has(String(row.id)) ? " new" : ""}">
      <div class="bubble" data-message="${row.id}" data-pinned="${row.pinned ? 1 : ""}" data-text="${escapeHTML(row.content)}">${quote}${body}
      <small>${row.encrypted ? "🔒 " : ""}${row.pinned ? "📌 " : ""}${formatTime(row.created_at)}${own ? (row.is_read ? " <b>✓✓</b>" : " ✓") : ""}</small></div></div>`;
  }).join("") : note("Dis bonjour 👋");

  const pinned = data.find(r => r.pinned);
  const banner = panelBody.querySelector("#chatPinned");
  banner.hidden = !pinned;
  banner.textContent = pinned ? "📌 " + pinned.content : "";
  banner.onclick = () => log.querySelector(`[data-message="${pinned.id}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  log.scrollTop = log.scrollHeight;

  await supabaseClient.from("messages").update({ is_read: true })
    .eq("user_id", other).eq("recipient_id", currentUser.id).eq("is_read", false);
  await loadChatBadge();
}

async function openChat(other) {
  const ready = await prepareKey(other);
  if (ready === false) return;
  const people = await fetchProfiles([other]);
  const person = people.get(other);
  const round = "border:0;background:none;font-size:22px;padding:6px";

  openPanel(person?.full_name || person?.username || "Discussion", `
    <div id="chatPinned" hidden></div>
    <div id="chatLog" data-with="${other}" style="height:calc(100vh - 240px);overflow-y:auto"></div>
    <div id="chatActions" hidden></div>
    <div id="chatReply" hidden><div><b>Réponse</b><span></span></div><button type="button" aria-label="Annuler">✕</button></div>
    <div id="emojiBar" hidden>${"😀 😂 🥰 😍 😎 😭 😅 🙏 👍 👏 🔥 ❤️ 🎉 😡 🤔 😴".split(" ").map(e => `<button type="button">${e}</button>`).join("")}</div>
    <div class="chat-bar" style="display:flex;gap:4px;align-items:center;margin-top:8px">
      <button type="button" id="emojiBtn" aria-label="Emojis" style="${round}"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M8 14q4 4 8 0M9 9h.01M15 9h.01"/></svg></button>
      <input id="chatInput" maxlength="500" placeholder="Message" style="flex:1;min-width:0;padding:12px;border-radius:22px;border:1px solid #555">
      <label aria-label="Envoyer une photo" style="${round}"><svg viewBox="0 0 24 24"><path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.5"/></svg><input type="file" id="chatPhoto" accept="image/*" hidden></label>
      <button id="chatSend" aria-label="Envoyer"><svg viewBox="0 0 24 24"><path d="M4 4l17 8-17 8 3-8zM7 12h6"/></svg></button>
    </div>`);
  chatShown = "";
  replyTo = null;

  const input = panelBody.querySelector("#chatInput");
  const send = panelBody.querySelector("#chatSend");
  const emojis = panelBody.querySelector("#emojiBar");
  const deliver = async extra => {
    if (!sharedKeys.has(other)) {
      alert("Ton ami doit d'abord ouvrir une discussion pour activer le chiffrement.");
      return false;
    }
    extra.content = await encryptText(other, extra.content);
    const { error } = await supabaseClient.from("messages")
      .insert({ user_id: currentUser.id, recipient_id: other, ...extra, ...(replyTo && { reply_to: replyTo }) });
    if (error) alert("Envoi impossible. Vous devez être abonnés l'un à l'autre. (" + error.message + ")");
    else { setReply(null); await loadChat(other); }
    return !error;
  };
  const submit = async () => {
    const content = input.value.trim();
    if (!content || send.disabled) return;
    send.disabled = true;
    if (await deliver({ content })) input.value = "";
    send.disabled = false;
  };
  send.addEventListener("click", submit);
  panelBody.querySelector("#chatReply button").addEventListener("click", () => setReply(null));

  // Glisser un message vers la droite pour répondre
  const log = panelBody.querySelector("#chatLog");
  let start = null, moved = null, distance = 0;
  log.addEventListener("touchstart", event => {
    moved = event.target.closest("[data-message]");
    start = event.touches[0];
    distance = 0;
  }, { passive: true });
  log.addEventListener("touchmove", event => {
    if (!moved) return;
    const dx = event.touches[0].clientX - start.clientX;
    if (Math.abs(event.touches[0].clientY - start.clientY) > Math.abs(dx)) return;
    distance = Math.max(0, Math.min(dx, 80));
    moved.style.transform = `translateX(${distance}px)`;
  }, { passive: true });
  const release = () => {
    if (moved) moved.style.transform = "";
    if (moved && distance > 50) setReply(moved);
    moved = null;
  };
  log.addEventListener("touchend", release);
  log.addEventListener("touchcancel", release);
  input.addEventListener("keydown", event => { if (event.key === "Enter") submit(); });
  panelBody.querySelector("#emojiBtn").addEventListener("click", () => { emojis.hidden = !emojis.hidden; });
  emojis.addEventListener("click", event => {
    if (event.target.tagName === "BUTTON") input.value += event.target.textContent;
  });
  panelBody.querySelector("#chatPhoto").addEventListener("change", async event => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file || !file.type.startsWith("image/")) return;
    const image = await compressImage(file);
    const path = `${currentUser.id}/${other}/${Date.now()}.enc`;
    if (!sharedKeys.has(other)) return deliver({ content: "" });
    const box = await seal(sharedKeys.get(other), await image.arrayBuffer(), `${currentUser.id}>${other}`);
    const { error } = await supabaseClient.storage.from("chat").upload(path, new Blob([box.iv, box.data]), { contentType: "application/octet-stream" });
    if (error) return alert("Photo non envoyée : " + error.message);
    await deliver({ content: "📷 Photo", image_path: path });
  });
  await loadChat(other);
}

chatButton.addEventListener("click", openChats);

panelBody.addEventListener("click", async event => {
  const chat = event.target.closest("[data-chat]");
  if (chat) return openChat(chat.dataset.chat);

  // Toucher un message : épingler ou supprimer (une photo s'ouvre en grand)
  const quote = event.target.closest("[data-quote]");
  if (quote) {
    panelBody.querySelector(`[data-message="${CSS.escape(quote.dataset.quote)}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  const message = event.target.closest("[data-message]");
  if (!message) return;
  const bar = panelBody.querySelector("#chatActions");
  const other = panelBody.querySelector("#chatLog").dataset.with;
  const { message: id, pinned } = message.dataset;
  const add = (label, run) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.onclick = async () => {
      bar.hidden = true;
      const { error } = (await run?.()) || {};
      if (error) return alert("Action impossible : " + error.message);
      if (run) await loadChat(other);
    };
    bar.append(button);
  };
  bar.textContent = "";
  add("↩️ Répondre", null);
  bar.lastChild.onclick = () => { bar.hidden = true; setReply(message); };
  add(pinned ? "📌 Désépingler" : "📌 Épingler", () => supabaseClient.rpc("pin_message", { message_id: id, value: !pinned }));
  if (message.closest(".own")) add("🗑️ Supprimer", () => supabaseClient.from("messages").delete().eq("id", id));
  add("Annuler");
  bar.hidden = false;
});

// Bouton « Message » sur le profil d'un ami
const showProfile = openProfile;
openProfile = async function (userId) {
  await showProfile(userId);
  if (!currentUser || userId === currentUser.id || memberId !== userId) return;
  if (!(await friendIds()).includes(userId) || memberId !== userId) return;
  panelBody.querySelector("#memberPosts")?.insertAdjacentHTML("beforebegin",
    `<p style="text-align:center"><button data-chat="${userId}" style="${actionStyle}">💬 Message</button></p>`);
};

// Actualisation : discussion ouverte toutes les 4 s, compteur toutes les 20 s
setInterval(() => {
  const log = panelBody.querySelector("#chatLog");
  if (log && !panel.hidden && !document.hidden) loadChat(log.dataset.with);
}, 4000);
setInterval(() => {
  if (currentUser && !document.hidden) loadChatBadge();
}, 20000);
setTimeout(loadChatBadge, 2500);


// =================================
// PARAMÈTRES PAR CATÉGORIE
// =================================

const clickId = id => () => document.getElementById(id)?.click();
const clickMenu = start => () => [...document.querySelectorAll(".profile-more-dropdown button")]
  .find(button => button.textContent.includes(start))?.click();

function openHidden() {
  openPanel("Publications masquées", "");
  const ids = hiddenIds();
  panelBody.innerHTML = ids.length
    ? `<p>${ids.length} publication(s) masquée(s).</p><button id="showAll" style="${actionStyle}">Tout réafficher</button>`
    : note("Aucune publication masquée.");
  panelBody.querySelector("#showAll")?.addEventListener("click", () => {
    store("dl_hidden_" + currentUser.id, []);
    renderPosts();
    openHidden();
  });
}

const legal = (title, lines) => () => textPage(title, lines);

let privacyPage = legal("Politique de confidentialité", [
  "<strong>Données enregistrées</strong> : adresse e-mail, nom, pseudo, biographie, photos, publications, commentaires, abonnements et messages.",
  "<strong>Usage</strong> : faire fonctionner DreamLife. Les données sont hébergées par Supabase, le site par GitHub.",
  "<strong>Visibilité</strong> : ton profil est visible par les membres. Tu choisis qui voit chaque publication.",
  "<strong>Messages</strong> : non chiffrés de bout en bout ; le responsable du site peut techniquement y accéder.",
  "<strong>Photos</strong> : une personne qui possède le lien exact d'une photo peut l'ouvrir.",
  "<strong>Tes droits</strong> : tu peux télécharger tes données. Pour supprimer ton compte, écris à @henrijoel."
]);

let termsPage = legal("Conditions d'utilisation", [
  "DreamLife est réservé aux personnes d'au moins 13 ans.",
  "Tu es responsable de ce que tu publies et tu dois avoir le droit de le partager.",
  "Le harcèlement, la haine, la violence, les contenus sexuels et les arnaques sont interdits.",
  "L'administrateur peut supprimer un contenu qui ne respecte pas ces règles."
]);

function categories() {
  const groups = [
    ["Compte", [
      ["👤", "Modifier le profil", clickId("editProfileBtn")],
      ["📷", "Photo de profil", () => profilePhotoInput.click()],
      ["🔑", "Changer le mot de passe", openPassword],
      ["✅", "Certification", clickId("settingsVerifyBtn")],
      ["↗️", "Partager le profil", clickMenu("Partager le profil")]
    ]],
    ["Confidentialité et notifications", [
      ["⚙️", "Audience et notifications", openSettings],
      ["🙈", "Publications masquées", openHidden]
    ]],
    ["Ton activité", [
      ["★", "Publications enregistrées", openSaved],
      ["📊", "Mes statistiques", openStats],
      ["🖼️", "Mes photos", openGallery],
      ["⬇️", "Télécharger mes données", downloadData]
    ]],
    ["Affichage et langue", [
      ["🌓", read("dl_light", false) ? "Mode nuit" : "Mode clair", () => toggle("dl_light")],
      ["🔠", "Taille du texte", openTextSize],
      ["📶", read("dl_saver", false) ? "Désactiver l'économie de données" : "Économie de données", () => toggle("dl_saver")],
      ["🌍", "Langue", openLanguages]
    ]],
    ["Aide et informations", [
      ["❓", "Centre d'aide", clickMenu("Aide")],
      ["📜", "Règles de la communauté", clickMenu("Règles")],
      ["🔒", "Politique de confidentialité", privacyPage],
      ["📄", "Conditions d'utilisation", termsPage]
    ]],
    ["Session", [["🚪", "Se déconnecter", clickId("settingsLogoutBtn")]]]
  ];
  if (profile.isAdmin) {
    groups.splice(-1, 0, ["Administration", [["🛡️", "Signalements", openReports]]]);
  }
  return groups;
}

const LINE_ICONS = {
  "📷": "M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z",
  "🔑": "M14 4a6 6 0 1 1-5.500 8.500L3 18v3h4v-3h3l1.500-2M16 8h.01",
  "✅": "M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM8.500 12l2.500 2.500 4.500-5",
  "↗️": "M14 4l7 7-7 7v-4c-5 0-8 2-11 6 0-7 4-12 11-12z",
  "⚙️": "M6 10h12v11H6zM8 10V7a4 4 0 0 1 8 0v3",
  "🙈": "M3 3l18 18M10 6h2c6 0 9 6 9 6l-3 3.500M6 8c-2 2-3 4-3 4s3 6 9 6h3",
  "★": "M6 3h12v18l-6-4-6 4z",
  "📊": "M5 21V11M12 21V4M19 21v-7",
  "🖼️": "M4 4h16v16H4zM4 17l5-5 4 4 3-3 4 4",
  "⬇️": "M12 3v12m-5-5 5 5 5-5M4 20h16",
  "🌓": "M20 15A9 9 0 1 1 9 4a7 7 0 0 0 11 11z",
  "🔠": "M3 6h12M9 6v13M13 12h8M17 12v7",
  "📶": "M5 20v-4M10 20v-8M15 20V8M20 20V4",
  "🌍": "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c-4 5-4 13 0 18 4-5 4-13 0-18",
  "❓": "M9 9a3 3 0 1 1 4 3c-1 .500-1 1-1 2M12 18h.01",
  "📜": "M6 3h12v18H6zM9 8h6M9 12h6M9 16h4",
  "🔒": "M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z",
  "📄": "M6 3h9l4 4v14H6zM14 3v5h5",
  "🚪": "M10 4H4v16h6M15 8l4 4-4 4M19 12H9",
  "🛡️": "M5 21V4h12l-2 4 2 4H5"
};

let fromSettings = false;
function backToSettings() {
  if (fromSettings) openAllSettings();
}
panel.querySelector("#panelClose").addEventListener("click", () => {
  if (!panel.classList.contains("tk")) backToSettings();
});
document.getElementById("closeProfileSettingsBtn")?.addEventListener("click", backToSettings);
document.querySelector("nav")?.addEventListener("click", () => { fromSettings = false; });

function openTextSize() {
  showSheet([["petit", "Petit"], ["moyen", "Moyen"], ["grand", "Grand"]].map(([size, label]) => ({
    label, run: () => { store("dl_size", size); applyDisplayPrefs(); if (fromSettings) openAllSettings(); }
  })));
}

function openAllSettings() {
  if (!currentUser) return;
  openPanel("Paramètres et confidentialité", "");
  panel.classList.add("tk");
  fromSettings = false;
  categories().forEach(([title, items]) => {
    const group = document.createElement("div");
    group.className = "settings-group";
    group.innerHTML = `<h4>${title}</h4>`;
    items.forEach(([symbol, label, run]) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "settings-action-btn";
      button.innerHTML = `<svg viewBox="0 0 24 24"><path d="${LINE_ICONS[symbol] || "M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14z"}"/></svg><span>${label}</span><i>›</i>`;
      button.addEventListener("click", () => {
        closePanel();
        fromSettings = symbol !== "🚪";
        run();
        if (symbol === "🌓" || label === "Économie de données") openAllSettings();
      });
      group.appendChild(button);
    });
    panelBody.appendChild(group);
  });
}

// Le bouton ⋮ ouvre directement l'écran rangé
document.querySelector(".profile-more-trigger")?.addEventListener("click", event => {
  event.preventDefault();
  event.stopImmediatePropagation();
  openAllSettings();
}, true);

const panelTheme = document.createElement("style");
panelTheme.textContent = `
#socialPanel .settings-group h4{color:#a5a5b0;font-size:13px}
html.light #socialPanel .settings-group{background:#fff}
html.light #socialPanel .settings-action-btn{color:#16161c}
#socialPanel.tk{background:#0c0c10!important}
#socialPanel.tk #panelTitle{flex:1;text-align:center;font-size:17px}
#socialPanel.tk .settings-group{background:#1b1b22;border-radius:12px;padding:4px 14px;margin:8px 0}
#socialPanel.tk .settings-group h4{margin:10px 0 2px;font-size:13px;font-weight:600}
#socialPanel.tk .settings-action-btn{gap:14px;padding:14px 0;font-size:15px;text-align:left}
#socialPanel.tk svg{width:21px;height:21px;flex:none;fill:none;stroke:#8e8e98;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
#socialPanel.tk .settings-action-btn span{flex:1}
#socialPanel.tk i{font-style:normal;color:#8e8e98;font-size:20px}
html.light #socialPanel.tk{background:#f1f1f2!important}
html.light #socialPanel.tk .settings-group{background:#fff}
#storiesList .story-item:first-child .story-avatar{border:0!important;background:none!important}
#storiesList .story-avatar>:not(.story-plus){width:100%!important;height:100%!important;margin:0!important;border:0!important;box-shadow:none!important;border-radius:50%;object-fit:cover}`;
document.head.appendChild(panelTheme);


// =================================
// LANGUES
// =================================

const language = read("dl_lang", "fr");

function openLanguages() {
  openPanel("Langue", [["fr", "Français"], ["en", "English"], ["es", "Español"]].map(([code, name]) =>
    `<button data-lang="${code}" class="settings-action-btn">${name}<span>${code === language ? "✓" : ""}</span></button>`).join(""));
}

panelBody.addEventListener("click", event => {
  const button = event.target.closest("[data-lang]");
  if (!button) return;
  store("dl_lang", button.dataset.lang);
  window.location.reload();
});

// français | anglais | espagnol
const WORDS = `
Accueil|Home|Inicio
Amis|Friends|Amigos
Alertes|Alerts|Alertas
Profil|Profile|Perfil
Fil d'actualité|News feed|Noticias
Pour toi|For you|Para ti
Votre story|Your story|Tu historia
Qu'est-ce que vous avez en tête ?|What's on your mind?|¿Qué estás pensando?
Nouvelle publication|New post|Nueva publicación
Publier|Post|Publicar
Qui peut voir :|Who can see:|Quién puede ver:
Commentaires|Comments|Comentarios
Mes publications|My posts|Mis publicaciones
Publications|Posts|Publicaciones
Abonnés|Followers|Seguidores
Abonnements|Following|Siguiendo
S'abonner|Follow|Seguir
Abonné ✓|Following ✓|Siguiendo ✓
Modifier le profil|Edit profile|Editar perfil
Paramètres|Settings|Ajustes
Compte|Account|Cuenta
Photo de profil|Profile photo|Foto de perfil
Changer le mot de passe|Change password|Cambiar contraseña
Certification|Verification|Verificación
Partager le profil|Share profile|Compartir perfil
Confidentialité et notifications|Privacy and notifications|Privacidad y notificaciones
Audience et notifications|Audience and notifications|Audiencia y notificaciones
Publications masquées|Hidden posts|Publicaciones ocultas
Ton activité|Your activity|Tu actividad
Publications enregistrées|Saved posts|Publicaciones guardadas
Mes statistiques|My statistics|Mis estadísticas
Mes photos|My photos|Mis fotos
Télécharger mes données|Download my data|Descargar mis datos
Affichage et langue|Display and language|Pantalla e idioma
Mode clair|Light mode|Modo claro
Mode nuit|Dark mode|Modo oscuro
Texte plus grand|Larger text|Texto más grande
Texte normal|Normal text|Texto normal
Économie de données|Data saver|Ahorro de datos
Désactiver l'économie de données|Turn off data saver|Desactivar ahorro de datos
Langue|Language|Idioma
Aide et informations|Help and information|Ayuda e información
Centre d'aide|Help centre|Centro de ayuda
Règles de la communauté|Community rules|Normas de la comunidad
Politique de confidentialité|Privacy policy|Política de privacidad
Conditions d'utilisation|Terms of use|Condiciones de uso
Session|Session|Sesión
Se déconnecter|Log out|Cerrar sesión
Administration|Administration|Administración
Signalements|Reports|Denuncias
Messages|Messages|Mensajes
Message|Message|Mensaje
Envoyer|Send|Enviar
Écrire un message...|Write a message...|Escribe un mensaje...
Écrire un commentaire...|Write a comment...|Escribe un comentario...
Membres|Members|Miembros
Notifications|Notifications|Notificaciones
🌍 Public|🌍 Public|🌍 Público
👥 Amis|👥 Friends|👥 Amigos
🔒 Moi uniquement|🔒 Only me|🔒 Solo yo`;

function startTranslation() {
  const column = language === "en" ? 1 : 2;
  const dictionary = new Map(WORDS.trim().split("\n").map(line => {
    const parts = line.split("|");
    return [parts[0], parts[column]];
  }));
  const userText = ".post-text,.post-user strong,[data-message],.comment-item p,#profileName,#profileBio";
  const translate = root => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node = root.nodeType === 3 ? root : walker.nextNode();
    while (node) {
      const value = dictionary.get(node.nodeValue.trim());
      if (value && value !== node.nodeValue.trim() && !node.parentElement?.closest(userText)) {
        node.nodeValue = node.nodeValue.replace(node.nodeValue.trim(), value);
      }
      node = walker.nextNode();
    }
    root.querySelectorAll?.("input[placeholder]").forEach(input => {
      const value = dictionary.get(input.placeholder);
      if (value && value !== input.placeholder) input.placeholder = value;
    });
  };
  document.documentElement.lang = language;
  translate(document.body);
  new MutationObserver(changes => changes.forEach(change => {
    change.addedNodes.forEach(translate);
    if (change.type !== "childList") translate(change.target);
  })).observe(document.body, { childList: true, subtree: true, characterData: true });
}

if (language !== "fr") startTranslation();


// =================================
// ICÔNES, PROFIL COMPACT, ONGLETS
// =================================

const svg = path => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
const NAV = {
  home: "M3 11 12 3l9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  friends: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 4a4 4 0 0 1 0 7M18 14a7 7 0 0 1 4 7",
  notifications: "M6 9a6 6 0 0 1 12 0c0 7 3 7 3 9H3c0-2 3-2 3-9M10 21h4",
  profile: "M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM3 22a9 9 0 0 1 18 0"
};
document.querySelectorAll(".bottom-nav .nav-item").forEach(item => {
  const holder = item.querySelector("span");
  if (holder && NAV[item.dataset.page]) holder.innerHTML = svg(NAV[item.dataset.page]);
});

setBadge = count => {
  const button = document.getElementById("notificationBtn");
  if (button) button.innerHTML = svg(NAV.notifications) + (count ? " " + count : "");
};
setBadge(0);

// Les discussions sont dans l'onglet Amis du bas
const friendsTab = document.querySelector('.nav-item[data-page="friends"]');
chatButton.hidden = true;
chatButton.style.display = "none";

loadChatBadge = async () => {
  if (!currentUser || !friendsTab) return;
  const count = (await unreadMessages()).length;
  friendsTab.querySelector("span").innerHTML = svg(NAV.friends) +
    (count ? `<sup style="color:#e1306c;font-weight:700">${count}</sup>` : "");
};

async function openFriendsTab() {
  await openChats();
  panelBody.insertAdjacentHTML("afterbegin",
    `<button type="button" id="findMembers" style="${actionStyle};width:100%;margin-bottom:8px">🔍 Trouver des amis</button>`);
  panelBody.querySelector("#findMembers")?.addEventListener("click", openFriends);
}

friendsTab?.addEventListener("click", event => {
  event.stopImmediatePropagation();
  openFriendsTab();
}, true);

// Photo et texte dans la fenêtre de publication
const addPhoto = document.createElement("button");
addPhoto.type = "button";
addPhoto.id = "addPhotoBtn";
addPhoto.className = "settings-action-btn";
addPhoto.innerHTML = "<span>🖼️ Ajouter une photo</span><span>›</span>";
addPhoto.addEventListener("click", () => photoInput?.click());
createWindow.firstElementChild.appendChild(addPhoto);

// Onglets « Photos » et « Textes »
let profileTab = "photos";

function tabbedPosts(list, rows, draw) {
  const photos = rows.filter(post => post.image);
  const texts = rows.filter(post => !post.image);
  const chip = (id, label, total) => `<button type="button" data-tab="${id}" class="dl-chip ${profileTab === id ? "on" : ""}">${label} <small>${total}</small></button>`;
  const body = profileTab === "photos"
    ? (photos.length
      ? `<div class="dl-grid">${photos.map(post => `<img src="${escapeHTML(post.image)}" alt="Publication" data-open="${post.id}">`).join("")}</div>`
      : note("Aucune photo publiée."))
    : (texts.length ? texts.map(createPostHTML).join("") : note("Aucun texte publié."));

  list.innerHTML = `<div class="dl-chips">${chip("photos", "Photos", photos.length)}${chip("texts", "Textes", texts.length)}</div>${body}`;
  list.querySelectorAll("[data-tab]").forEach(button => button.addEventListener("click", () => {
    profileTab = button.dataset.tab;
    draw();
  }));
  list.querySelectorAll("[data-open]").forEach(image => image.addEventListener("click", () => {
    openPost(rows.find(post => post.id === image.dataset.open));
  }));
}

function openPost(post) {
  if (!post) return;
  openPanel("Publication", "");
  memberPosts = [post];
  panelBody.innerHTML = createPostHTML(post);
  panelReload = async () => {
    const fresh = posts.find(item => item.id === post.id);
    if (fresh) openPost(fresh);
    else closePanel();
  };
}

renderProfilePosts = () => {
  const list = document.getElementById("profilePostsList");
  const own = posts.filter(post => post.isOwn);
  const count = document.getElementById("profilePostsCount");
  if (count) count.textContent = own.length;
  if (list) tabbedPosts(list, own, renderProfilePosts);
};

const loadMemberCards = loadMemberPosts;
loadMemberPosts = async userId => {
  await loadMemberCards(userId);
  const list = panelBody.querySelector("#memberPosts");
  if (!list || memberId !== userId) return;
  const rows = memberPosts;
  const draw = () => tabbedPosts(list, rows, draw);
  draw();
};

// Changer la photo de profil (avec recadrage)
const cameraInput = document.createElement("input");
cameraInput.type = "file";
cameraInput.accept = "image/*";
cameraInput.capture = "user";

const cropper = document.createElement("div");
cropper.id = "cropper";
cropper.hidden = true;
cropper.innerHTML = `
  <div id="cropArea"><img alt="Recadrage" draggable="false"></div>
  <input type="range" id="cropZoom" min="1" max="3" step="0.01" aria-label="Zoom">
  <p>Déplace la photo avec ton doigt et ajuste le zoom.</p>
  <div><button type="button" id="cropCancel">Annuler</button> <button type="button" id="cropSave">Enregistrer</button></div>`;
document.body.appendChild(cropper);

const cropImage = cropper.querySelector("img");
const cropZoom = cropper.querySelector("#cropZoom");
const SIZE = 280;
let crop = { x: 0, y: 0, scale: 1 };
let drag = null;

function drawCrop() {
  const scale = crop.scale * Number(cropZoom.value);
  const width = cropImage.naturalWidth * scale;
  const height = cropImage.naturalHeight * scale;
  crop.x = Math.min(0, Math.max(SIZE - width, crop.x));
  crop.y = Math.min(0, Math.max(SIZE - height, crop.y));
  cropImage.style.width = width + "px";
  cropImage.style.height = height + "px";
  cropImage.style.transform = `translate(${crop.x}px, ${crop.y}px)`;
}

function openCropper(file) {
  if (!file.type.startsWith("image/")) return alert("Choisis une image.");
  cropImage.onload = () => {
    crop.scale = SIZE / Math.min(cropImage.naturalWidth, cropImage.naturalHeight);
    cropZoom.value = 1;
    crop.x = (SIZE - cropImage.naturalWidth * crop.scale) / 2;
    crop.y = (SIZE - cropImage.naturalHeight * crop.scale) / 2;
    cropper.hidden = false;
    drawCrop();
  };
  cropImage.src = URL.createObjectURL(file);
}

cropZoom.addEventListener("input", drawCrop);
const area = cropper.querySelector("#cropArea");
area.addEventListener("pointerdown", event => {
  drag = { x: event.clientX - crop.x, y: event.clientY - crop.y };
  area.setPointerCapture(event.pointerId);
});
area.addEventListener("pointermove", event => {
  if (!drag) return;
  crop.x = event.clientX - drag.x;
  crop.y = event.clientY - drag.y;
  drawCrop();
});
area.addEventListener("pointerup", () => { drag = null; });
area.addEventListener("pointercancel", () => { drag = null; });
cropper.querySelector("#cropCancel").addEventListener("click", () => { cropper.hidden = true; });

cropper.querySelector("#cropSave").addEventListener("click", async event => {
  const button = event.currentTarget;
  button.disabled = true;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 600;
  const scale = crop.scale * Number(cropZoom.value);
  canvas.getContext("2d").drawImage(cropImage,
    -crop.x / scale, -crop.y / scale, SIZE / scale, SIZE / scale, 0, 0, 600, 600);
  try {
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.85));
    const { url } = await uploadImage("avatars", new File([blob], "avatar.jpg", { type: "image/jpeg" }), 600);
    if (await saveProfile({ avatar_url: url })) cropper.hidden = true;
  } catch (error) {
    alert("Envoi de la photo impossible : " + error.message);
  }
  button.disabled = false;
});

[profilePhotoInput, cameraInput].forEach(input => input.addEventListener("change", event => {
  event.stopImmediatePropagation();
  const file = input.files[0];
  input.value = "";
  if (file && currentUser) openCropper(file);
}, true));

profileAvatar?.addEventListener("click", event => {
  event.stopImmediatePropagation();
  const actions = [];
  if (profile.photo) actions.push({ label: "👁️ Voir la photo", run: () => {
    openPanel("Photo de profil", `<img src="${escapeHTML(profile.photo)}" alt="Photo de profil" style="width:100%">`);
  } });
  actions.push({ label: "🖼️ Choisir dans la galerie", run: () => profilePhotoInput.click() });
  actions.push({ label: "📷 Prendre une photo", run: () => cameraInput.click() });
  if (profile.photo) actions.push({ label: "🗑️ Supprimer la photo", danger: true, run: () => {
    if (confirm("Supprimer ta photo de profil ?")) saveProfile({ avatar_url: null });
  } });
  showSheet(actions);
}, true);

const layout = document.createElement("style");
layout.textContent = `
#profileSection .profile-header{position:relative;display:flex;flex-direction:column;align-items:center;background:none;border:0;box-shadow:none;padding:4px 0 0;margin:0}
#profileSection .profile-photo-container{order:1;margin:0}
#profileSection .profile-avatar,#profileSection #profilePhoto{width:88px;height:88px;font-size:26px}
#profileSection .profile-name-line{order:2;margin:6px 0 0}
#profileSection #profileName{font-size:17px;margin:0}
#profileSection #profileUsername{order:3;font-size:13px;margin:0}
#profileSection .profile-follow-stats{order:4;width:100%;border:0;margin:8px 0;padding:0}
#profileSection .profile-stat strong{font-size:17px}
#profileSection .profile-stat span{font-size:12px}
#profileSection #profileBio{order:5;font-size:13px;margin:0 0 8px}
#profileSection .profile-actions{position:absolute;top:0;left:0;margin:0;width:auto}
#profileSection .profile-more-trigger{width:40px;height:40px;background:none;border:0}
#editProfileBtn,#profileSection .verification-free-text,#profileSection .profile-publications>.section-heading{display:none!important}
.dl-chips{display:flex;gap:8px;margin:8px 0}
.dl-chip{padding:8px 16px;border-radius:20px;border:1px solid #555;background:none;color:inherit;font-weight:600}
.dl-chip.on{background:#8055ff;border-color:#8055ff;color:#fff}
.dl-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:2px}
.dl-grid img{width:100%;aspect-ratio:3/4;object-fit:cover;cursor:pointer}
#cropper{position:fixed;inset:0;z-index:960;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#000;color:#fff;padding:16px}
#cropper[hidden]{display:none}
#cropArea{position:relative;width:280px;height:280px;overflow:hidden;border-radius:50%;border:2px solid #fff;touch-action:none}
#cropArea img{position:absolute;top:0;left:0;max-width:none}
#cropZoom{width:280px}
#cropper button{padding:12px 24px;border:0;border-radius:22px;background:#333;color:#fff}
#cropper #cropSave{background:#8055ff}
`;
document.head.appendChild(layout);
renderProfilePosts();

// Photos entières, agrandissement au toucher et story sans débordement
const photoStyle = document.createElement("style");
photoStyle.textContent = `
#postsList .post-image,.dl-post .post-image{height:auto!important;max-height:60vh!important;object-fit:contain!important;background:rgba(127,127,127,.12);cursor:pointer}
#storiesList .story-avatar{position:relative!important;width:46px!important;height:46px!important;min-height:0!important;padding:0!important}
#storiesList .story-avatar>img{position:absolute!important;inset:0;width:46px!important;height:46px!important;border-radius:50%!important;object-fit:cover}
#photoViewer{position:fixed;inset:0;z-index:99999;background:#000;display:flex;align-items:center;justify-content:center}
#photoViewer img{max-width:100%;max-height:100%;object-fit:contain}
#photoViewer button{position:absolute;top:calc(12px + env(safe-area-inset-top,0px));right:14px;border:0;background:none;color:#fff;font-size:28px}`;
document.head.append(photoStyle);

document.addEventListener("click", event => {
  const photo = event.target.closest?.(".post-image");
  if (!photo) return;
  // En économie de données, le premier toucher affiche la photo, le second l'agrandit
  if (document.documentElement.classList.contains("saver") && !photo.classList.contains("shown")) {
    photo.classList.add("shown");
    return;
  }
  const viewer = document.createElement("div");
  viewer.id = "photoViewer";
  viewer.innerHTML = '<img alt="Photo publiée"><button type="button" aria-label="Fermer">✕</button>';
  viewer.querySelector("img").src = photo.src;
  viewer.addEventListener("click", () => viewer.remove());
  document.body.append(viewer);
}, true);

const chatStyle = document.createElement("style");
chatStyle.textContent = `
.bubble-row{display:flex;margin:5px 0}.bubble-row.own{justify-content:flex-end}
.bubble{max-width:78%;padding:7px 11px;border-radius:18px 18px 18px 5px;overflow-wrap:anywhere;background:#2a2a36;color:#fff;transition:transform .15s;touch-action:pan-y}
.bubble .text{white-space:pre-wrap}html.light .bubble-row:not(.own) .bubble{background:#fff;color:#16161c}
.quote{border-left:4px solid #60a5fa;background:rgba(127,127,127,.2);border-radius:8px;padding:5px 9px;margin-bottom:5px;font-size:13px}.quote b{display:block;font-size:12px}
#chatReply:not([hidden]){display:flex;align-items:center;gap:8px;margin-top:6px}#chatReply>div{flex:1;min-width:0;border-left:4px solid #2563eb;background:rgba(37,99,235,.12);border-radius:8px;padding:6px 10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#chatReply b,#chatReply span{display:block;overflow:hidden;text-overflow:ellipsis}#chatReply button{border:0;background:none;color:inherit;font-size:18px}
.chat-bar svg{width:23px;height:23px;display:block;fill:none;stroke:#8e8e98;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
#chatSend{width:44px;height:44px;flex:none;border:0;border-radius:50%;background:linear-gradient(45deg,#2563eb,#1e40af);display:grid;place-items:center}#chatSend svg{stroke:#fff}
.own .bubble{background:linear-gradient(45deg,#2563eb,#1e40af);border-radius:18px 18px 5px 18px}
.bubble small{display:block;font-size:10px;opacity:.75;text-align:right}.bubble small b{color:#7fe3ff}
.bubble-row.new{animation:pop .25s ease-out}
@keyframes pop{from{opacity:0;transform:translateY(12px) scale(.94)}}
#chatPinned{padding:8px 12px;border-radius:10px;background:rgba(128,85,255,.18);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#emojiBar button{border:0;background:none;font-size:24px;padding:5px}
#chatActions button{margin:6px 6px 0 0;padding:9px 13px;border:0;border-radius:18px;background:#2563eb;color:#fff}`;
document.head.append(chatStyle);

// ===== Blocage, signalement de problème, choix des notifications, suppression =====
const NOTIF_KINDS = [["like", "J'aime"], ["comment", "Commentaires"], ["message", "Messages"]];
const notifOn = kind => read("dl_notif_" + kind, true);
const mutedKinds = () => ["like", "comment"].filter(kind => !notifOn(kind));

// Les choix s'appliquent à la liste des alertes, au compteur et au badge des messages
const allMessages = unreadMessages;
unreadMessages = async () => notifOn("message") ? allMessages() : [];
const allBadge = loadBadge;
loadBadge = async function () {
  const muted = mutedKinds();
  if (!muted.length || !currentUser || !profileSettings.notifications) return allBadge();
  const { count } = await supabaseClient.from("notifications")
    .select("*", { count: "exact", head: true })
    .eq("recipient_id", currentUser.id).eq("is_read", false)
    .not("type", "in", `(${muted.join()})`);
  setBadge(count || 0);
};
function openNotificationChoices() {
  openPanel("Notifications", NOTIF_KINDS.map(([kind, label]) =>
    `<label style="display:flex;justify-content:space-between;padding:14px 4px">${label}
     <input type="checkbox" data-notif="${kind}" ${notifOn(kind) ? "checked" : ""}></label>`).join(""));
  panelBody.querySelectorAll("[data-notif]").forEach(box => box.addEventListener("change", () => {
    store("dl_notif_" + box.dataset.notif, box.checked);
    loadBadge();
    loadChatBadge();
  }));
}

async function setBlocked(userId, blocked) {
  const table = supabaseClient.from("blocks");
  const { error } = blocked
    ? await table.insert({ blocker_id: currentUser.id, blocked_id: userId })
    : await table.delete().eq("blocker_id", currentUser.id).eq("blocked_id", userId);
  if (error) { alert("Action impossible : " + error.message); return false; }
  await loadPosts();
  return true;
}

const profileWithoutBlock = openProfile;
openProfile = async function (userId) {
  await profileWithoutBlock(userId);
  if (!currentUser || userId === currentUser.id || memberId !== userId) return;
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Bloquer";
  button.style.cssText = "display:block;margin:10px auto;border:0;background:none;color:#ef4444;font-size:14px";
  button.onclick = async () => {
    if (confirm("Bloquer cette personne ? Vous ne pourrez plus vous écrire ni voir vos publications.")
        && await setBlocked(userId, true)) closePanel();
  };
  panelBody.querySelector("#memberPosts")?.before(button);
};

async function openBlocked() {
  openPanel("Personnes bloquées", note("Chargement..."));
  const { data, error } = await supabaseClient.from("blocks").select("blocked_id").eq("blocker_id", currentUser.id);
  if (error) { panelBody.innerHTML = note("Chargement impossible."); return; }
  const people = await fetchProfiles(data.map(row => row.blocked_id));
  panelBody.innerHTML = data.length ? "" : note("Tu n'as bloqué personne.");
  data.forEach(({ blocked_id }) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "settings-action-btn";
    button.textContent = "Débloquer " + (people.get(blocked_id)?.full_name || "ce membre");
    button.onclick = async () => { if (await setBlocked(blocked_id, false)) openBlocked(); };
    panelBody.append(button);
  });
}

function openProblem() {
  openPanel("Signaler un problème", `
    <textarea id="problemText" maxlength="1000" rows="6" placeholder="Décris le problème" style="width:100%;box-sizing:border-box;padding:12px;border-radius:12px"></textarea>
    <button type="button" id="problemSend" style="${actionStyle};margin-top:10px">Envoyer</button>`);
  const send = panelBody.querySelector("#problemSend");
  send.onclick = async () => {
    const message = panelBody.querySelector("#problemText").value.trim();
    if (!message) return;
    send.disabled = true;
    const { error } = await supabaseClient.from("problem_reports").insert({ user_id: currentUser.id, message });
    send.disabled = false;
    if (error) return alert("Envoi impossible : " + error.message);
    alert("Merci, ton signalement est envoyé.");
    closePanel();
  };
}

async function deleteAccount() {
  if (prompt("Cette action est définitive. Écris SUPPRIMER pour confirmer.") !== "SUPPRIMER") return;
  const uid = currentUser.id;
  const { error } = await supabaseClient.rpc("delete_my_account");
  if (error) return alert("Suppression impossible : " + error.message);
  await supabaseClient.auth.signOut({ scope: "local" });
  alert("Ton compte a été supprimé.");
  location.reload();
}

const baseCategories = categories;
categories = () => [...baseCategories(), ["Sécurité", [
  ["⚙️", "Personnes bloquées", openBlocked],
  ["📶", "Choisir mes notifications", openNotificationChoices],
  ["❓", "Signaler un problème", openProblem],
  ["🚪", "Supprimer mon compte", deleteAccount]
]]];

// ===== Chiffrement de bout en bout du chat (ECDH P-256 + AES-GCM) =====
const E2E = "e2e1:";
const sharedKeys = new Map();
const utf8 = text => new TextEncoder().encode(text);
const toB64 = buffer => { let s = ""; new Uint8Array(buffer).forEach(b => { s += String.fromCharCode(b); }); return btoa(s); };
const fromB64 = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));
const curve = { name: "ECDH", namedCurve: "P-256" };

async function seal(key, bytes, context) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: utf8(context) }, key, bytes);
  return { iv, data };
}
const unseal = (key, iv, data, context) =>
  crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: utf8(context) }, key, data);

async function codeKey(code, salt) {
  const base = await crypto.subtle.importKey("raw", utf8(code.toUpperCase().replace(/[^A-Z0-9]/g, "")), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 310000, hash: "SHA-256" },
    base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

async function myKeys() {
  const uid = currentUser.id;
  const local = read("dl_e2e_" + uid, null);
  const mine = await supabaseClient.from("chat_public_keys").select("public_key").eq("user_id", uid).maybeSingle();
  if (mine.error) { alert("Chiffrement indisponible : " + mine.error.message); return null; }
  if (mine.data && local?.pub.x === mine.data.public_key.x) return local;

  if (mine.data) {
    const backup = await supabaseClient.from("chat_key_backups").select("*").eq("user_id", uid).maybeSingle();
    if (backup.error) { alert("Chiffrement indisponible : " + backup.error.message); return null; }
    if (backup.data) {
      const code = prompt("Entre ton code de récupération pour lire tes messages.");
      if (code) {
        try {
          const key = await codeKey(code, fromB64(backup.data.salt));
          const plain = await unseal(key, fromB64(backup.data.iv), fromB64(backup.data.secret), uid);
          const keys = { priv: JSON.parse(new TextDecoder().decode(plain)), pub: mine.data.public_key };
          store("dl_e2e_" + uid, keys);
          return keys;
        } catch (e) { alert("Code incorrect."); return null; }
      }
    }
    if (prompt("Code perdu ? Écris NOUVEAU pour créer une nouvelle clé. Tes anciens messages chiffrés seront perdus.") !== "NOUVEAU") return null;
  }

  const pair = await crypto.subtle.generateKey(curve, true, ["deriveKey"]);
  const priv = await crypto.subtle.exportKey("jwk", pair.privateKey);
  const pub = await crypto.subtle.exportKey("jwk", pair.publicKey);
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const code = [...crypto.getRandomValues(new Uint8Array(20))]
    .map((n, i) => (i && i % 5 === 0 ? "-" : "") + alphabet[n % 32]).join("");
  prompt("Ton code de récupération. Copie-le et garde-le en lieu sûr : il ne sera plus affiché.", code);
  if (!confirm("As-tu bien enregistré ton code ?")) return null;

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const box = await seal(await codeKey(code, salt), utf8(JSON.stringify(priv)), uid);
  const saved = await supabaseClient.from("chat_key_backups")
    .upsert({ user_id: uid, salt: toB64(salt), iv: toB64(box.iv), secret: toB64(box.data) });
  const published = saved.error ? saved : await supabaseClient.from("chat_public_keys").upsert({ user_id: uid, public_key: pub });
  if (published.error) { alert("Clé non enregistrée : " + published.error.message); return null; }
  const keys = { priv, pub };
  store("dl_e2e_" + uid, keys);
  return keys;
}

// false : ma clé n'est pas prête ; null : le correspondant n'a pas encore activé le chiffrement
async function prepareKey(other) {
  sharedKeys.delete(other);
  const keys = await myKeys();
  if (!keys) return false;
  const { data, error } = await supabaseClient.from("chat_public_keys").select("public_key").eq("user_id", other).maybeSingle();
  if (error || !data) return null;
  const seenName = `dl_peer_${currentUser.id}_${other}`;
  const seen = read(seenName, null);
  if (seen && seen !== data.public_key.x) alert("La clé de sécurité de ce contact a changé. Vérifie auprès de lui avant d'écrire quelque chose de sensible.");
  store(seenName, data.public_key.x);
  const priv = await crypto.subtle.importKey("jwk", keys.priv, curve, false, ["deriveKey"]);
  const pub = await crypto.subtle.importKey("jwk", data.public_key, curve, false, []);
  sharedKeys.set(other, await crypto.subtle.deriveKey({ name: "ECDH", public: pub }, priv,
    { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]));
  return true;
}

async function encryptText(other, text) {
  const box = await seal(sharedKeys.get(other), utf8(text), `${currentUser.id}>${other}`);
  return E2E + toB64(box.iv) + ":" + toB64(box.data);
}

async function decryptRows(other, rows) {
  const key = sharedKeys.get(other);
  for (const row of rows) {
    if (!row.content.startsWith(E2E)) continue;
    const context = `${row.user_id}>${row.recipient_id}`;
    row.encrypted = true;
    try {
      const [, iv, data] = row.content.split(":");
      row.content = new TextDecoder().decode(await unseal(key, fromB64(iv), fromB64(data), context));
      if (row.image_path && !chatUrls.has(row.image_path)) {
        const file = await supabaseClient.storage.from("chat").download(row.image_path);
        const bytes = new Uint8Array(await file.data.arrayBuffer());
        const plain = await unseal(key, bytes.slice(0, 12), bytes.slice(12), context);
        chatUrls.set(row.image_path, URL.createObjectURL(new Blob([plain], { type: "image/jpeg" })));
      }
    } catch (e) {
      row.content = "🔒 Message illisible";
    }
  }
}

// ===== À propos et textes légaux =====
const LEGAL_MAIL = "contact.dreamlifeapp@gmail.com";
const legalPage = (title, sections) => openPanel(title,
  `<p><small>Mise à jour : 1er janvier 2027</small></p>` + sections.map(([head, text]) =>
    `<h4 style="margin:18px 0 6px">${head}</h4><p style="line-height:1.55;margin:0">${text}</p>`).join("")
  + `<p style="margin-top:20px">Contact : <a href="mailto:${LEGAL_MAIL}">${LEGAL_MAIL}</a></p>`);

function aboutPage() {
  legalPage("À propos", [
    ["Bienvenue sur DreamLife", "DreamLife est un réseau social né au Togo. Son idée tient en trois mots : partager, découvrir et s'inspirer. C'est un espace pour raconter ton quotidien, montrer ce que tu aimes, suivre les personnes qui comptent pour toi et rester en contact avec tes amis, dans une interface simple."],
    ["Notre histoire", "DreamLife est un projet de YOUNG SMART WORLD (YSW), un groupe de jeunes amis qui veulent apprendre en créant leurs propres applications. Le projet est encore jeune : il grandit avec les idées et les remarques de ceux qui l'utilisent."],
    ["Notre vision", "Nous voulons montrer que des jeunes peuvent construire au Togo des outils utiles, et offrir un lieu où chacun s'exprime avec respect."],
    ["Publier et découvrir", "Publie des textes et des photos, ajoute des stories, aime, commente, enregistre et partage. Le fil « Pour toi » met en avant des publications selon ce que tu aimes, leur popularité et leur fraîcheur."],
    ["Discuter avec tes amis", "Quand vous êtes abonnés l'un à l'autre, vous pouvez vous écrire, envoyer des photos et des emojis, répondre à un message précis et en épingler. Les nouveaux messages marqués 🔒 sont chiffrés de bout en bout."],
    ["Une application à ton goût", "Choisis le mode clair ou sombre, la taille du texte, l'économie de données, tes notifications et le public de tes publications."],
    ["Ta sécurité", "Tu peux bloquer une personne, signaler une publication ou un problème, et supprimer ton compte. Des règles de la communauté protègent tout le monde, en particulier les mineurs."],
    ["Ce que nous ne proposons pas", "Il n'y a ni appels ni envoi de vidéos dans les discussions : nous voulons une messagerie légère et simple."],
    ["Aide-nous à progresser", "Une idée, un bug ou une question ? Utilise « Signaler un problème » dans les paramètres ou écris-nous. Merci de faire partie de l'aventure DreamLife."]
  ]);
}

termsPage = () => legalPage("Conditions d'utilisation", [
  ["Acceptation", "En utilisant DreamLife, projet de YOUNG SMART WORLD (YSW) au Togo, tu acceptes ces conditions et les Règles de la communauté."],
  ["Âge", "Il faut avoir au moins 13 ans. Avant 18 ans, l'accord d'un parent ou tuteur est nécessaire."],
  ["Ton compte", "Donne des informations exactes, protège ton mot de passe et n'usurpe pas l'identité d'autrui. Tu es responsable de l'activité de ton compte."],
  ["Tes contenus", "Tes contenus restent les tiens. Tu nous autorises seulement à les héberger et à les afficher dans DreamLife selon tes réglages. Publie uniquement ce que tu as le droit de partager."],
  ["Modération", "Un contenu ou un compte qui enfreint ces règles ou la loi peut être retiré ou suspendu. Tu peux contester par e-mail."],
  ["Certification", "Le badge est gratuit, n'est pas garanti et peut être retiré."],
  ["Disponibilité", "DreamLife est un projet en développement : des pannes, erreurs ou pertes de données sont possibles. Cela ne limite pas les droits que la loi te garantit."],
  ["Fin du compte", "Tu peux supprimer ton compte dans Paramètres, rubrique Sécurité."],
  ["Ce qui est interdit", "Il est interdit de pirater ou surcharger l'application, de créer des comptes automatiques, de collecter les données des membres, de diffuser des virus ou de contourner un blocage ou une suspension."],
  ["Tes échanges avec les autres", "Chaque membre est responsable de ce qu'il publie et envoie. Reste prudent : ne partage jamais ton mot de passe, ton code de récupération ou de l'argent avec un inconnu."],
  ["Respect des créations", "Ne publie pas les photos, textes ou œuvres d'autrui sans autorisation. Si quelqu'un utilise ton contenu, écris-nous avec les détails."],
  ["Changements et droit applicable", "Les changements importants seront annoncés dans l'application. Le droit togolais s'applique."]
]);

privacyPage = () => legalPage("Politique de confidentialité", [
  ["Responsable", "YOUNG SMART WORLD (YSW), Togo."],
  ["Données enregistrées", "E-mail, nom, pseudo, bio, photo ; publications, stories, commentaires, j'aime, abonnements, notifications ; messages ; blocages, signalements et demandes de certification. Nos hébergeurs peuvent aussi enregistrer des données techniques comme l'adresse IP."],
  ["Pourquoi", "Faire fonctionner ton compte, afficher les contenus, protéger la communauté et classer le fil « Pour toi » selon tes j'aime, la popularité, la fraîcheur et ce que tu as déjà vu."],
  ["Statistiques", "Quand tu regardes la publication d'un autre membre, une vue est enregistrée. Son auteur voit des totaux dans ses statistiques."],
  ["Messages", "Les messages et photos de discussion marqués 🔒 sont chiffrés de bout en bout. Les anciens messages sans 🔒 ne le sont pas. Restent visibles dans la base : qui écrit à qui, quand, et les états lu, épinglé ou réponse. Ta clé est gardée sur ton appareil et sa sauvegarde est protégée par ton code de récupération. Ce système n'a pas été audité par un expert indépendant."],
  ["Qui voit quoi", "Une publication publique est visible par les autres membres. Les photos publiées peuvent être accessibles à toute personne qui en a le lien. Les responsables de l'application peuvent accéder aux données non chiffrées pour l'entretien et la modération."],
  ["Prestataires", "Supabase (comptes, base de données, fichiers) et GitHub Pages (site). Les données peuvent être traitées hors du Togo. Nous ne vendons pas tes données."],
  ["Sur ton appareil", "Tes préférences, ta session, ta clé de discussion et les publications déjà vues sont gardées dans le navigateur."],
  ["Conservation", "Tant que ton compte existe. Après sa suppression, certains fichiers ou sauvegardes techniques peuvent subsister ; écris-nous pour demander leur effacement."],
  ["Tes choix", "Tu peux modifier ton profil, choisir le public de tes publications, couper des notifications, bloquer une personne, télécharger certaines de tes données et supprimer ton compte."],
  ["Sécurité", "La connexion est protégée (HTTPS) et des règles limitent l'accès à la base de données. Aucun système n'est parfaitement sûr : choisis un mot de passe unique et protège ton téléphone."],
  ["Mineurs", "DreamLife est réservée aux 13 ans et plus. Un parent peut nous écrire pour demander la suppression des données d'un enfant."],
  ["Tes droits", "Selon la loi togolaise n° 2019-014 sur les données personnelles, tu peux demander l'accès, la correction ou la suppression de tes données, ou t'opposer à leur traitement. Écris-nous. Tu peux aussi saisir l'IPDCP, l'autorité togolaise de protection des données."]
]);

const rulesPage = () => legalPage("Règles de la communauté", [
  ["Respect", "Pas d'insultes, de harcèlement, de menaces ni de discours de haine."],
  ["Protection des mineurs", "Tout contenu sexuel impliquant un mineur et toute tentative de manipulation d'un mineur sont strictement interdits."],
  ["Contenus interdits", "Pas de nudité, de violence choquante, d'incitation à se faire du mal, de drogues, d'armes à vendre ni d'activité illégale."],
  ["Honnêteté", "Pas d'arnaques, de faux comptes, de spam ni de fausses informations nuisibles."],
  ["Vie privée", "Ne publie pas les photos ou informations privées d'une personne sans son accord."],
  ["Photos et stories", "Vérifie avant de publier : évite d'afficher ton adresse, tes documents, ton numéro ou des informations sur ton école."],
  ["Discussions privées", "Les règles s'appliquent aussi en privé. N'insiste pas si quelqu'un ne répond pas, et ne transfère pas ses messages ou photos pour lui nuire."],
  ["En cas d'infraction", "Selon la gravité, nous pouvons retirer un contenu, suspendre ou supprimer un compte, et prévenir les autorités lorsque quelqu'un est en danger."],
  ["Agir", "Bloque la personne et signale le contenu ou le problème. En cas de danger immédiat, contacte la police."]
]);

const categoriesBeforeLegal = categories;
categories = () => [...categoriesBeforeLegal().map(([title, items]) =>
  [title, items.map(item => item[1] === "Règles de la communauté" ? [item[0], item[1], rulesPage] : item)]),
  ["À propos", [["❓", "À propos de DreamLife", aboutPage]]]];

document.getElementById("consentBox")?.addEventListener("click", event => {
  const link = event.target.closest("[data-legal]");
  if (!link) return;
  event.preventDefault();
  (link.dataset.legal === "terms" ? termsPage : privacyPage)();
  panel.style.zIndex = "100000";
});
panel.querySelector("#panelClose").addEventListener("click", () => { panel.style.zIndex = ""; });

// ===== Navigation : la barre du bas reste utilisable sur toutes les pages =====
const bottomNav = document.querySelector("nav.bottom-nav");
const navStyle = document.createElement("style");
navStyle.textContent = `#createWindow{bottom:var(--nav-h,0px)!important}#socialPanel:not(:has(#chatLog)){bottom:var(--nav-h,0px)!important;height:auto!important}`;
document.head.append(navStyle);
new ResizeObserver(() => document.documentElement.style.setProperty("--nav-h", bottomNav.offsetHeight + "px"))
  .observe(bottomNav);
// Avant d'ouvrir un onglet, on ferme la page affichée
bottomNav.addEventListener("click", () => { closePanel(); closeCreate(); }, true);

// ===== Paramètres : flèche de retour, et on y revient après chaque choix =====
const panelClose = panel.querySelector("#panelClose");
const panelBack = document.createElement("button");
panelBack.type = "button";
panelBack.id = "panelBack";
panelBack.textContent = "‹";
panelBack.setAttribute("aria-label", "Retour aux paramètres");
panelBack.style.cssText = "border:0;background:none;color:inherit;font-size:32px;line-height:1;padding:0 12px 4px 0";
panelBack.hidden = true;
panel.querySelector("#panelTitle").before(panelBack);
panelBack.addEventListener("click", () => openAllSettings());

// Quitter volontairement les paramètres (barre du bas ou ✕ de la page principale)
const leaveSettings = () => { fromSettings = false; };
bottomNav.addEventListener("click", leaveSettings, true);
window.addEventListener("click", event => {
  if (panelClose.contains(event.target) && panel.classList.contains("tk")) leaveSettings();
}, true);

const settingsWindows = [panel, verificationModal, settingsModal, sheet].filter(Boolean);
const isOpen = element => !element.hidden && getComputedStyle(element).display !== "none";
const watchSettings = new MutationObserver(() => {
  panelBack.hidden = !fromSettings || panel.classList.contains("tk");
  if (fromSettings && !settingsWindows.some(isOpen)) openAllSettings();
});
settingsWindows.forEach(element =>
  watchSettings.observe(element, { attributes: true, attributeFilter: ["hidden", "class", "style"] }));
watchSettings.observe(panelBody, { childList: true });


// =================================
// SIGNALER UN MEMBRE
// =================================

const REPORT_REASONS = ["Harcèlement ou menaces", "Faux compte ou usurpation", "Contenu choquant ou sexuel", "Mise en danger d'un enfant", "Arnaque ou spam", "Autre"];

const profileWithoutReport = openProfile;
openProfile = async function (userId) {
  await profileWithoutReport(userId);
  if (!currentUser || userId === currentUser.id || memberId !== userId) return;
  if (panelBody.querySelector("#reportMember")) return;
  const button = document.createElement("button");
  button.type = "button";
  button.id = "reportMember";
  button.textContent = "⚑ Signaler ce membre";
  button.style.cssText = "display:block;margin:10px auto;border:0;background:none;color:#ef4444;font-size:14px";
  button.onclick = () => showSheet(REPORT_REASONS.map(reason => ({
    label: reason,
    run: async () => {
      const { error } = await supabaseClient.from("user_reports")
        .insert({ reporter_id: currentUser.id, reported_id: userId, reason });
      alert(!error ? "Merci, ce membre a été signalé."
        : error.code === "23505" ? "Tu as déjà signalé ce membre pour ce motif."
        : "Signalement impossible : " + error.message);
    }
  })));
  panelBody.querySelector("#memberPosts")?.before(button);
};

async function openUserReports() {
  openPanel("Membres signalés", note("Chargement..."));
  const { data, error } = await supabaseClient.from("user_reports")
    .select("id, reported_id, reason, created_at").order("created_at", { ascending: false });
  if (error) { panelBody.innerHTML = note("Chargement impossible : " + error.message); return; }

  const people = await fetchProfiles(data.map(row => row.reported_id));
  panelBody.innerHTML = data.length ? data.map(row => `
    <div class="settings-group">
      <strong data-profile="${row.reported_id}" style="cursor:pointer">${escapeHTML(people.get(row.reported_id)?.full_name || "Membre")}</strong>
      <p>${escapeHTML(row.reason)} · ${formatTime(row.created_at)}</p>
      <button type="button" data-done="${row.id}" style="${actionStyle}">Marquer comme traité</button>
    </div>`).join("") : note("Aucun membre signalé.");

  panelBody.querySelectorAll("[data-done]").forEach(button => button.onclick = async () => {
    const result = await supabaseClient.from("user_reports").delete().eq("id", button.dataset.done);
    if (result.error) alert("Action impossible : " + result.error.message);
    else openUserReports();
  });
}

const categoriesWithoutReports = categories;
categories = () => {
  const groups = categoriesWithoutReports();
  if (profile.isAdmin) groups.splice(-1, 0, ["Membres signalés", [["⚑", "Voir les signalements de membres", openUserReports]]]);
  return groups;
};


// =================================
// MENU ⋯ DU PROFIL D'UN MEMBRE
// =================================

const openPanelWithoutMore = openPanel;
openPanel = function (title, html) {
  document.getElementById("memberMore")?.remove();
  openPanelWithoutMore(title, html);
};

const profileWithoutMore = openProfile;
openProfile = async function (userId) {
  await profileWithoutMore(userId);
  if (!currentUser || userId === currentUser.id || memberId !== userId) return;

  const block = [...panelBody.querySelectorAll("button")].find(button => button.textContent === "Bloquer");
  const report = panelBody.querySelector("#reportMember");
  if (!block && !report) return;
  if (block) block.style.display = "none";
  if (report) report.style.display = "none";

  document.getElementById("memberMore")?.remove();
  const more = document.createElement("button");
  more.type = "button";
  more.id = "memberMore";
  more.textContent = "⋯";
  more.setAttribute("aria-label", "Options du profil");
  more.style.cssText = "margin-left:auto;margin-right:18px;background:none;border:0;color:inherit;font-size:30px;line-height:1";
  more.onclick = () => showSheet([
    block && { label: "🚫 Bloquer", danger: true, run: () => block.click() },
    report && { label: "⚑ Signaler ce membre", danger: true, run: () => report.click() }
  ].filter(Boolean));
  panel.querySelector("#panelClose").before(more);
};
