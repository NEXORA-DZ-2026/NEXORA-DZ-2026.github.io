const fs = require("node:fs");
const assert = require("node:assert/strict");

const html = fs.readFileSync("index.html", "utf8");
const expected = [
  "id", "user_id", "content", "media_url", "media_type", "media_urls",
  "created_at", "music_url", "music_title", "music_artist",
  "visibility", "download_permission", "share_permission"
];
const projectionPattern = /db\.from\("posts"\)\.select\("([^"]+)"\)/;

function assertProjection(section, label) {
  const match = section.match(projectionPattern);
  assert.ok(match, label + " must use an explicit post projection");
  assert.deepEqual(match[1].split(","), expected, label + " projection must match reviewed post-card fields");
  assert.doesNotMatch(section, /db\.from\("posts"\)\.select\("\*"\)/, label + " must not fetch every posts column");
}

const loadStart = html.indexOf("async function loadPosts(options={})");
const loadEnd = html.indexOf("\nasync function openPostEditModal", loadStart);
assert.ok(loadStart >= 0 && loadEnd > loadStart, "Feed loader boundaries must exist");
const loader = html.slice(loadStart, loadEnd);
assertProjection(loader, "Home feed");

const renderStart = html.indexOf("async function renderPost(post,list,isDetail=false)");
const renderEnd = html.indexOf("\nasync function ", renderStart + 20);
assert.ok(renderStart >= 0 && renderEnd > renderStart, "Post renderer boundaries must exist");
const renderer = html.slice(renderStart, renderEnd);
for (const field of ["id", "user_id", "content", "media_url", "media_type", "media_urls", "created_at", "music_url", "music_title", "music_artist"]) {
  assert.match(renderer, new RegExp("\\bpost\\." + field + "\\b"), "Post renderer must retain " + field);
}
assert.match(renderer, /openPostPermissionEditor\(post,"visibility"\)/, "Visibility editor must remain wired");
assert.match(renderer, /openPostPermissionEditor\(post,"download_permission"\)/, "Download permission editor must remain wired");
assert.match(renderer, /openPostPermissionEditor\(post,"share_permission"\)/, "Share permission editor must remain wired");
assert.match(renderer, /openPostEditModal\(post\)/, "Post edit flow must remain wired");

const profileLoaderStart = html.indexOf("async function loadProfilePosts()");
const profileLoaderEnd = html.indexOf("\nasync function ", profileLoaderStart);
assert.ok(profileLoaderStart >= 0 && profileLoaderEnd > profileLoaderStart, "Own-profile post loader must exist");
const ownProfileLoader = html.slice(profileLoaderStart, profileLoaderEnd);
assertProjection(ownProfileLoader, "Own-profile feed");
assert.match(ownProfileLoader, /renderPost\(post,box\)/, "Own-profile cards must still use the standard renderer");

const memberStart = html.indexOf("async function openMemberProfile(userId)");
const memberEnd = html.indexOf("\nasync function setPostReaction", memberStart);
assert.ok(memberStart >= 0 && memberEnd > memberStart, "Member-profile loader boundaries must exist");
const memberLoader = html.slice(memberStart, memberEnd);
assertProjection(memberLoader, "Member-profile feed");
assert.match(memberLoader, /renderPost\(item,list\)/, "Member-profile cards must still use the standard renderer");


const commentsStart = html.indexOf("async function loadComments(id,box,post)");
const commentsEnd = html.indexOf("\nfunction makeComment", commentsStart);
assert.ok(commentsStart >= 0 && commentsEnd > commentsStart, "Comment loader boundaries must exist");
const commentsLoader = html.slice(commentsStart, commentsEnd);
assert.match(commentsLoader, /db\.from\("comments"\)\.select\("id,user_id,content,parent_id"\)/, "Comment loader must use the minimal reviewed projection");
assert.doesNotMatch(commentsLoader, /db\.from\("comments"\)\.select\("\*"\)/, "Comment loader must not fetch every comment column");
assert.match(commentsLoader, /\.order\("created_at",\{ascending:true\}\)/, "Comment ordering must remain oldest-first");
const commentRendererStart = html.indexOf("function makeComment(c,all,post)");
const commentRendererEnd = html.indexOf("\nasync function ", commentRendererStart);
assert.ok(commentRendererStart >= 0 && commentRendererEnd > commentRendererStart, "Comment renderer boundaries must exist");
const commentRenderer = html.slice(commentRendererStart, commentRendererEnd);
for (const field of ["id", "user_id", "content"]) {
  assert.match(commentRenderer, new RegExp("\\bc\\." + field + "\\b"), "Comment renderer must retain " + field);
}
assert.match(commentRenderer, /post_id:post\.id,user_id:currentUser\.id,content:i\.value\.trim\(\),parent_id:c\.id/, "Reply creation must retain parent linkage");
assert.match(commentRenderer, /\.delete\(\)\.eq\("id",c\.id\)/, "Comment deletion must remain wired");
assert.match(commentRenderer, /all\.filter\(x=>x\.parent_id===c\.id\)/, "Nested replies must remain rendered");
assert.match(commentRenderer, /x\.parent_id===c\.id/, "Parent linkage must remain available for nested replies");


const searchStart = html.indexOf("async function nexoraSearchRun(raw)");
const searchEnd = html.indexOf("\nasync function ", searchStart + 20);
assert.ok(searchStart >= 0 && searchEnd > searchStart, "Search handler boundaries must exist");
const searchHandler = html.slice(searchStart, searchEnd);
const searchPostQueries = [...searchHandler.matchAll(/db\.from\("posts"\)\.select\("([^"]+)"\)/g)];
assert.equal(searchPostQueries.length, 2, "Search must retain separate text-post and video-post queries");
for (const query of searchPostQueries) assert.deepEqual(query[1].split(","), expected, "Search result cards must receive the reviewed post fields");
assert.equal((searchHandler.match(/renderPost\(post,holder\)/g) || []).length, 2, "Both search result types must retain standard post rendering");

const jobsStart = html.indexOf("async function nxJobsOpenFeed(target,kind,onBack)");
const jobsEnd = html.indexOf("\nasync function ", jobsStart + 20);
assert.ok(jobsStart >= 0 && jobsEnd > jobsStart, "Jobs feed handler boundaries must exist");
const jobsHandler = html.slice(jobsStart, jobsEnd);
assertProjection(jobsHandler, "Jobs applicant feed");
assert.match(jobsHandler, /for\(const post of posts\)await renderPost\(post,list\)/, "Jobs applicant posts must retain standard post rendering");


const pageCardStart = html.indexOf("function pageCardMarkup(p,n)");
const pageCardEnd = html.indexOf("\nasync function loadPagesList", pageCardStart);
assert.ok(pageCardStart >= 0 && pageCardEnd > pageCardStart, "Page card renderer boundaries must exist");
const pageCard = html.slice(pageCardStart, pageCardEnd);
for (const field of ["id", "name", "username", "category", "avatar_url", "description"]) {
  assert.match(pageCard, new RegExp("\\bp\\." + field + "\\b"), "Page card must retain " + field);
}

const pagesListStart = html.indexOf("async function loadPagesList(term=\"\")");
const pagesListEnd = html.indexOf("\nasync function openPublicPage", pagesListStart);
assert.ok(pagesListStart >= 0 && pagesListEnd > pagesListStart, "Page list loader boundaries must exist");
const pagesList = html.slice(pagesListStart, pagesListEnd);
const pageListQueries = [...pagesList.matchAll(/db\.from\("nexora_pages"\)\.select\("([^"]+)"\)/g)];
assert.equal(pageListQueries.length, 2, "Public and own page lists must each use a reviewed projection");
for (const query of pageListQueries) assert.deepEqual(query[1].split(","), ["id","name","username","category","avatar_url","description","created_at"], "Page list projection must match card fields");
assert.ok(pagesList.includes("pageCardMarkup(pages[i],countResult?.error?0:countResult?.count||0)"), "Page list must preserve follower count display with bounded-batch results");

const pageDetailStart = html.indexOf("async function openPublicPage(id)");
const pageDetailEnd = html.indexOf("\nfunction initPagesHome", pageDetailStart);
assert.ok(pageDetailStart >= 0 && pageDetailEnd > pageDetailStart, "Page detail loader boundaries must exist");
const pageDetail = html.slice(pageDetailStart, pageDetailEnd);
assert.match(pageDetail, /db\.from\("nexora_pages"\)\.select\("id,owner_id,name,username,category,avatar_url,cover_url,description,is_public,linked_profile_id"\)/, "Page detail must use reviewed fields");
for (const field of ["owner_id","name","username","category","avatar_url","cover_url","description","is_public","linked_profile_id"]) {
  assert.match(pageDetail, new RegExp("\\bp\\." + field + "\\b"), "Page detail must retain " + field);
}


const otherStart = html.indexOf("async function showOther(p)");
const otherEnd = html.indexOf("\nasync function ", otherStart + 20);
assert.ok(otherStart >= 0 && otherEnd > otherStart, "Section router boundaries must exist");
const otherRouter = html.slice(otherStart, otherEnd);
const reelsQuery = otherRouter.match(/db\.from\("posts"\)\.select\("([^"]+)"\)\.eq\("media_type","video"\)\.order\("created_at",\{ascending:false\}\)\.limit\(40\)/);
assert.ok(reelsQuery, "Reels listing must use an explicit reviewed post projection");
assert.deepEqual(reelsQuery[1].split(","), ["id","user_id","content","media_url","created_at"], "Reels listing must retain only viewer-required post fields");

assert.match(pageDetail, /db\.from\("posts"\)\.select\("([^"]+)"\)\.eq\("user_id",p\.linked_profile_id\)\.is\("page_id",null\)/, "Linked page posts must use an explicit projection");
assert.deepEqual(pageDetail.match(/db\.from\("posts"\)\.select\("([^"]+)"\)\.eq\("user_id",p\.linked_profile_id\)/)[1].split(","), expected, "Linked page posts must retain reviewed post fields");
assert.match(pageDetail, /for\(const post of linkedPosts\.data\)await renderPost\(post,postsBox\)/, "Linked page posts must retain standard rendering");


const friendStart = html.indexOf('if(p==="friends"){');
const friendEnd = html.indexOf('\nif(p==="notifications")', friendStart);
assert.ok(friendStart >= 0 && friendEnd > friendStart, "Incoming friend request handler boundaries must exist");
const friendHandler = html.slice(friendStart, friendEnd);
assert.match(friendHandler, /db\.from\("friend_requests"\)\.select\("id,created_at"\)/, "Incoming requests must use the minimal reviewed projection");
assert.match(friendHandler, /\.eq\("receiver_id",currentUser\.id\)\.eq\("status","pending"\)\.order\("created_at",\{ascending:false\}\)/, "Incoming request filtering and newest-first order must remain");
assert.equal((friendHandler.match(/\.eq\("id",r\.id\)/g) || []).length, 2, "Accept and reject actions must both target the request id");
assert.match(friendHandler, /update\(\{status:"accepted"\}\)/, "Accept action must remain wired");
assert.match(friendHandler, /update\(\{status:"rejected"\}\)/, "Reject action must remain wired");


const notificationsStart = html.indexOf("async function renderNotifications(box)");
const notificationsEnd = html.indexOf("\nasync function ", notificationsStart + 30);
assert.ok(notificationsStart >= 0 && notificationsEnd > notificationsStart, "Notification renderer boundaries must exist");
const notifications = html.slice(notificationsStart, notificationsEnd);
const notificationPost = notifications.match(/db\.from\("posts"\)\.select\("([^"]+)"\)\.eq\("id",n\.target_post_id\)\.maybeSingle\(\)/);
assert.ok(notificationPost, "Opening a post notification must use an explicit post projection");
assert.deepEqual(notificationPost[1].split(","), expected, "Notification post detail must retain reviewed post fields");
assert.match(notifications, /if\(n\.target_comment_id\)openCommentsScreen\(post,null,n\.target_comment_id\)/, "Notification comment deep-link must remain wired");
assert.match(notifications, /else openPostDetail\(post\)/, "Notification post deep-link must remain wired");

console.log("NEXORA feed query projection tests passed");
