import { useEffect, useState } from "react";
import { apiRequest, ApiError } from "../api/client";
import {
  AdminDeveloper,
  AdminOverview,
  AdminUser,
  Game,
  GamePayload,
  Order,
  Role,
} from "../types";
import { AdminGameForm } from "../components/AdminGameForm";
import { StarRating } from "../components/StarRating";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const LOW_STOCK_THRESHOLD = 5;
const RECENT_ORDER_LIMIT = 6;

export const AdminDashboardPage = () => {
  const { user: currentUser } = useAuth();
  const [activeSection, setActiveSection] = useState<"catalog" | "moderation" | "analytics">(
    "catalog"
  );
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [developers, setDevelopers] = useState<AdminDeveloper[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [games, setGames] = useState<Game[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [showAllOrders, setShowAllOrders] = useState(false);
  const [selectedGame, setSelectedGame] = useState<Game | null>(null);
  const [stockDrafts, setStockDrafts] = useState<Record<number, string>>({});
  const [savingStockId, setSavingStockId] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);

  const hasMoreOrders = orders.length > RECENT_ORDER_LIMIT;
  const ordersExpanded = hasMoreOrders && showAllOrders;
  const visibleOrders = ordersExpanded ? orders : orders.slice(0, RECENT_ORDER_LIMIT);

  const loadData = async (resetMessage = true) => {
    setLoading(true);
    if (resetMessage) {
      setMessage("");
    }

    try {
      const [
        overviewResponse,
        developersResponse,
        usersResponse,
        gamesResponse,
        ordersResponse,
      ] = await Promise.all([
        apiRequest<{ overview: AdminOverview }>("/admin/overview"),
        apiRequest<{ developers: AdminDeveloper[] }>("/admin/developers"),
        apiRequest<{ users: AdminUser[] }>("/admin/users"),
        apiRequest<{ games: Game[] }>("/games"),
        apiRequest<{ orders: Order[] }>("/admin/orders"),
      ]);

      setOverview(overviewResponse.overview);
      setDevelopers(developersResponse.developers);
      setUsers(usersResponse.users);
      setGames(gamesResponse.games);
      setOrders(ordersResponse.orders);
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : "Unable to load admin dashboard.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const submitGame = async (payload: GamePayload) => {
    try {
      if (selectedGame) {
        await apiRequest(`/games/${selectedGame.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setMessage("Game updated successfully.");
      } else {
        await apiRequest("/games", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setMessage("Game created successfully.");
      }

      setSelectedGame(null);
      await loadData(false);
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : "Unable to save game.");
    }
  };

  const getStockDraft = (game: Game) => stockDrafts[game.id] ?? String(game.stock);

  const saveStock = async (game: Game) => {
    const draft = getStockDraft(game).trim();
    const nextStock = Number(draft);

    if (draft === "" || !Number.isSafeInteger(nextStock) || nextStock < 0) {
      setMessage(`Stock for ${game.title} must be a whole number of 0 or more.`);
      return;
    }

    setSavingStockId(game.id);

    try {
      const response = await apiRequest<{ message: string; game: Game }>(`/games/${game.id}/stock`, {
        method: "PATCH",
        body: JSON.stringify({ stock: nextStock }),
      });
      setGames((current) =>
        current.map((item) => (item.id === game.id ? { ...item, stock: response.game.stock } : item))
      );
      setStockDrafts((current) => {
        const { [game.id]: _removed, ...rest } = current;
        return rest;
      });
      setMessage(response.message);
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : "Unable to update stock.");
    } finally {
      setSavingStockId(null);
    }
  };

  const outOfStockCount = games.filter((game) => game.stock < 1).length;
  const lowStockCount = games.filter((game) => game.stock > 0 && game.stock <= LOW_STOCK_THRESHOLD).length;

  const deleteGame = async (gameId: number) => {
    if (!window.confirm("Delete this game from the catalog? This action cannot be undone.")) {
      return;
    }

    try {
      await apiRequest(`/games/${gameId}`, {
        method: "DELETE",
      });
      setMessage("Game deleted successfully.");
      if (selectedGame?.id === gameId) {
        setSelectedGame(null);
      }
      await loadData(false);
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : "Unable to delete game.");
    }
  };

  const updateRole = async (userId: number, role: Role) => {
    try {
      await apiRequest(`/admin/users/${userId}/role`, {
        method: "PATCH",
        body: JSON.stringify({ role }),
      });
      setMessage("User role updated.");
      await loadData(false);
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : "Unable to update role.");
    }
  };

  const toggleBan = async (userId: number, isBanned: boolean) => {
    try {
      await apiRequest(`/admin/users/${userId}/${isBanned ? "unban" : "ban"}`, {
        method: "PATCH",
      });
      setMessage(isBanned ? "User unbanned." : "User banned.");
      await loadData(false);
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : "Unable to update user status.");
    }
  };

  const deleteUser = async (userId: number) => {
    if (!window.confirm("Delete this user account? This action cannot be undone.")) {
      return;
    }

    try {
      await apiRequest(`/admin/users/${userId}`, {
        method: "DELETE",
      });
      setMessage("User account deleted.");
      await loadData(false);
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : "Unable to delete user.");
    }
  };

  const deleteReview = async (reviewId: number) => {
    if (!window.confirm("Are you sure you want to delete this review?")) return;
    try {
      await apiRequest(`/admin/reviews/${reviewId}`, { method: "DELETE" });
      setMessage("Review deleted successfully.");
      loadData(false);
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : "Unable to delete review.");
    }
  };

  if (loading) {
    return (
      <div className="panel">
        <p>Loading admin dashboard...</p>
      </div>
    );
  }

  return (
    <div className="stack-gap">
      <section className="panel">
        <div className="section-header">
          <div>
            <span className="eyebrow">Admin dashboard</span>
            <h2>Manage platform operations</h2>
          </div>
          <button className="button button-secondary" onClick={() => loadData()}>
            Refresh dashboard
          </button>
        </div>

        {message && <div className="status-banner">{message}</div>}

        <div className="dashboard-tabs" role="tablist" aria-label="Admin sections">
          <button
            type="button"
            className={`dashboard-tab ${activeSection === "catalog" ? "dashboard-tab-active" : ""}`}
            onClick={() => setActiveSection("catalog")}
          >
            Game catalog
          </button>
          <button
            type="button"
            className={`dashboard-tab ${activeSection === "moderation" ? "dashboard-tab-active" : ""}`}
            onClick={() => setActiveSection("moderation")}
          >
            User moderation
          </button>
          <button
            type="button"
            className={`dashboard-tab ${activeSection === "analytics" ? "dashboard-tab-active" : ""}`}
            onClick={() => setActiveSection("analytics")}
          >
            Revenue & orders
          </button>
        </div>

        {overview && (
          <div className="stat-grid">
            <article className="stat-card">
              <span>Active users</span>
              <strong>{overview.usersCount}</strong>
            </article>
            <article className="stat-card">
              <span>Deleted users</span>
              <strong>{overview.deletedUsersCount}</strong>
            </article>
            <article className="stat-card">
              <span>Total games</span>
              <strong>{overview.gamesCount}</strong>
            </article>
            <article className="stat-card">
              <span>Total orders</span>
              <strong>{overview.ordersCount}</strong>
            </article>
            <article className="stat-card">
              <span>Gross revenue</span>
              <strong>${overview.grossRevenue.toFixed(2)}</strong>
            </article>
            <article className="stat-card">
              <span>Platform share</span>
              <strong>${overview.platformRevenue.toFixed(2)}</strong>
            </article>
            <article className="stat-card">
              <span>Developer share</span>
              <strong>${overview.developerRevenue.toFixed(2)}</strong>
            </article>
            <article className="stat-card">
              <span>Flagged reviews</span>
              <strong>{overview.flaggedReviewCount}</strong>
            </article>
            <article className="stat-card">
              <span>Platform commission</span>
              <strong>{Math.round(overview.commissionRate * 100)}%</strong>
            </article>
          </div>
        )}
      </section>

      {activeSection === "catalog" && (
        <>
          <section className="panel">
            <div className="section-header">
              <div>
                <span className="eyebrow">Catalog</span>
                <h2>Game catalog management</h2>
              </div>
            </div>
            <p className="muted">
              Create new titles, edit existing catalog entries, assign developers, and manage
              discount settings from this section.
            </p>
          </section>

          <section className="management-layout">
            <AdminGameForm
              developers={developers.filter((developer) => !developer.isBanned && !developer.deletedAt)}
              selectedGame={selectedGame}
              onSubmit={submitGame}
              onCancel={() => setSelectedGame(null)}
              showDiscountField
              showStockField
            />

            <div className="panel">
              <div className="section-header">
                <h3>Game catalog</h3>
                <span className="muted">
                  {games.length} game(s)
                  {outOfStockCount > 0 && <span className="stock-out"> · {outOfStockCount} out of stock</span>}
                  {lowStockCount > 0 && <span className="stock-low"> · {lowStockCount} low stock</span>}
                </span>
              </div>

              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Title</th>
                      <th>Genre</th>
                      <th>Developer</th>
                      <th>Price</th>
                      <th>Stock</th>
                      <th>Discount</th>
                      <th>Release</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {games.map((game) => (
                      <tr key={game.id}>
                        <td>{game.title}</td>
                        <td>{game.genre || "Uncategorized"}</td>
                        <td>{game.developerCompany}</td>
                        <td>
                          {game.isDiscounted ? (
                            <div>
                              <div>${(game.finalPrice || game.price).toFixed(2)}</div>
                              <div className="muted price-strike">${(game.basePrice || game.price).toFixed(2)}</div>
                            </div>
                          ) : (
                            `$${game.price.toFixed(2)}`
                          )}
                        </td>
                        <td>
                          <form
                            className="stock-editor"
                            onSubmit={(event) => {
                              event.preventDefault();
                              saveStock(game);
                            }}
                          >
                            <input
                              type="number"
                              min={0}
                              step={1}
                              aria-label={`Stock for ${game.title}`}
                              value={getStockDraft(game)}
                              onChange={(event) =>
                                setStockDrafts((current) => ({ ...current, [game.id]: event.target.value }))
                              }
                            />
                            <button
                              type="submit"
                              className="button button-secondary"
                              disabled={
                                savingStockId === game.id || getStockDraft(game) === String(game.stock)
                              }
                            >
                              {savingStockId === game.id ? "Saving..." : "Save"}
                            </button>
                          </form>
                          {game.stock < 1 ? (
                            <div className="stock-out stock-note">Out of stock</div>
                          ) : game.stock <= LOW_STOCK_THRESHOLD ? (
                            <div className="stock-low stock-note">Low stock</div>
                          ) : null}
                        </td>
                        <td>{game.discountPercent ? `${game.discountPercent}%` : "-"}</td>
                        <td>{new Date(game.releaseDate).toLocaleDateString()}</td>
                        <td className="actions-inline">
                          <button
                            className="button button-secondary"
                            onClick={() => setSelectedGame(game)}
                          >
                            Edit
                          </button>
                          <button className="button button-secondary" onClick={() => deleteGame(game.id)}>
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </>
      )}

      {activeSection === "moderation" && (
        <>
          <section className="panel">
            <div className="section-header">
              <div>
                <span className="eyebrow">Governance</span>
                <h2>User moderation and trust signals</h2>
              </div>
            </div>
            <p className="muted">
              Review suspicious feedback, ban or unban accounts, adjust roles, and remove accounts when
              moderation action is required.
            </p>
          </section>

          <section className="management-layout">
            <div className="panel">
              <div className="section-header">
                <h3>Flagged reviews</h3>
                <span className="muted">{overview?.flaggedReviewCount || 0} flagged review(s)</span>
              </div>

              <div className="flagged-reviews-scroll">
                <div className="stack-gap">
                {overview?.flaggedReviews.length ? (
                  overview.flaggedReviews.map((review) => (
                    <article key={review.id} className="review-card">
                      <div className="review-header">
                        <div>
                          <strong>{review.user.username}</strong>
                          <div className="muted">
                            {review.game.title} - {new Date(review.createdAt).toLocaleString()}
                          </div>
                        </div>
                        <StarRating rating={review.rating} size="small" />
                      </div>

                      <p>{review.comment || "No written comment was left for this low review."}</p>
                      <div className="flagged-review-reasons">
                        {review.reasons.map((reason) => (
                          <span key={`${review.id}-${reason}`} className="flagged-review-chip">
                            {reason}
                          </span>
                        ))}
                      </div>
                      <div className="actions-row">
                        <Link
                          to={`/games/${review.game.id}#review-${review.id}`}
                          className="button button-secondary"
                        >
                          Inspect in store
                        </Link>
                        <button
                          className="button button-secondary"
                          onClick={() => deleteReview(review.id)}
                        >
                          Delete review
                        </button>
                        <button
                          className="button button-secondary"
                          disabled={Boolean(review.user.deletedAt) || currentUser?.id === review.user.id}
                          onClick={() => toggleBan(review.user.id, review.user.isBanned)}
                        >
                          {review.user.isBanned ? "Unban user" : "Ban user"}
                        </button>
                        <button
                          className="button button-secondary"
                          disabled={Boolean(review.user.deletedAt) || currentUser?.id === review.user.id}
                          onClick={() => deleteUser(review.user.id)}
                        >
                          {review.user.deletedAt ? "Deleted" : "Delete user"}
                        </button>
                      </div>
                    </article>
                  ))
                ) : (
                  <div className="empty-state">
                    <h3>No toxic reviews flagged</h3>
                    <p>The dashboard did not detect any clearly suspicious or hostile reviews right now.</p>
                  </div>
                )}
                </div>
              </div>
            </div>

            <div className="panel">
              <div className="section-header">
                <h3>User management</h3>
                <span className="muted">{users.length} user(s)</span>
              </div>

              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>User</th>
                      <th>Role</th>
                      <th>Status</th>
                      <th>Developer</th>
                      <th>Orders</th>
                      <th>Reviews</th>
                      <th>Change role</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((entry) => (
                      <tr key={entry.id}>
                        <td>
                          <strong>{entry.username}</strong>
                          {entry.fullName && <div className="user-full-name">{entry.fullName}</div>}
                          <div className="muted">{entry.email}</div>
                        </td>
                        <td>{entry.role}</td>
                        <td>{entry.deletedAt ? "Deleted" : entry.isBanned ? "Banned" : "Active"}</td>
                        <td>{entry.developerCompany || "-"}</td>
                        <td>{entry.orderCount}</td>
                        <td>{entry.reviewCount}</td>
                        <td>
                          <select
                            value={entry.role}
                            disabled={Boolean(entry.deletedAt)}
                            onChange={(event) => updateRole(entry.id, event.target.value as Role)}
                          >
                            <option value="CUSTOMER">CUSTOMER</option>
                            <option value="DEVELOPER">DEVELOPER</option>
                            <option value="ADMIN">ADMIN</option>
                          </select>
                        </td>
                        <td className="actions-inline">
                          <button
                            className="button button-secondary"
                            disabled={Boolean(entry.deletedAt)}
                            onClick={() => toggleBan(entry.id, entry.isBanned)}
                          >
                            {entry.isBanned ? "Unban" : "Ban"}
                          </button>
                          <button
                            className="button button-secondary"
                            disabled={Boolean(entry.deletedAt)}
                            onClick={() => deleteUser(entry.id)}
                          >
                            {entry.deletedAt ? "Deleted" : "Delete"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </>
      )}

      {activeSection === "analytics" && (
        <>
          <section className="panel">
            <div className="section-header">
              <div>
                <span className="eyebrow">Analytics</span>
                <h2>Revenue and orders</h2>
              </div>
            </div>
            <p className="muted">
              Track the latest completed purchases and monitor order activity directly from the admin
              dashboard.
            </p>
          </section>

          <section className="panel">
            <div className="section-header">
              <h3>{ordersExpanded ? "All orders" : "Recent orders"}</h3>
              <span className="muted">
                {orders.length} total {orders.length === 1 ? "order" : "orders"}
              </span>
            </div>

            <div className="stack-gap" id="admin-order-list">
              {visibleOrders.map((order) => (
                <article key={order.id} className="order-item-row">
                  <div>
                    <strong>
                      #{order.id} - {order.user?.username || "Customer"}
                    </strong>
                    <div className="muted">
                      {new Date(order.orderDate).toLocaleString()} - {order.payment?.paymentMethod}
                    </div>
                  </div>
                  <div className="price-tag">${order.totalAmount.toFixed(2)}</div>
                </article>
              ))}
              {hasMoreOrders && (
                <button
                  type="button"
                  className="button button-secondary"
                  aria-expanded={ordersExpanded}
                  aria-controls="admin-order-list"
                  onClick={() => setShowAllOrders((expanded) => !expanded)}
                >
                  {ordersExpanded ? "Show less" : "View all orders"}
                </button>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
};
