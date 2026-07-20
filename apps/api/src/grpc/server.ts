import {
	AdminService,
	AuthService,
	BookmarksService,
	CommentsService,
	FeedService,
	FollowsService,
	LikesService,
	NotificationsService,
	PostsService,
	SearchService,
	UsersService,
} from "@chirp/proto";
import { Server, ServerCredentials } from "@grpc/grpc-js";
import { adaptService } from "@protobuf-ts/grpc-backend";
import { createTracedContextFactory, wrapHandlerService } from "./handler-wrapper";
import { adminHandler } from "./handlers/admin.handler";
import { authHandler } from "./handlers/auth.handler";
import { bookmarksHandler } from "./handlers/bookmarks.handler";
import { commentsHandler } from "./handlers/comments.handler";
import { feedHandler } from "./handlers/feed.handler";
import { followsHandler } from "./handlers/follows.handler";
import { likesHandler } from "./handlers/likes.handler";
import { notificationsHandler } from "./handlers/notifications.handler";
import { postsHandler } from "./handlers/posts.handler";
import { searchHandler } from "./handlers/search.handler";
import { usersHandler } from "./handlers/users.handler";

const grpcOptions = { contextFactory: createTracedContextFactory() };

export function startGrpcServer(port: number): Promise<Server> {
	const server = new Server();

	server.addService(
		...adaptService(AuthService, wrapHandlerService("AuthService", authHandler), grpcOptions),
	);
	server.addService(
		...adaptService(PostsService, wrapHandlerService("PostsService", postsHandler), grpcOptions),
	);
	server.addService(
		...adaptService(
			CommentsService,
			wrapHandlerService("CommentsService", commentsHandler),
			grpcOptions,
		),
	);
	server.addService(
		...adaptService(LikesService, wrapHandlerService("LikesService", likesHandler), grpcOptions),
	);
	server.addService(
		...adaptService(
			FollowsService,
			wrapHandlerService("FollowsService", followsHandler),
			grpcOptions,
		),
	);
	server.addService(
		...adaptService(FeedService, wrapHandlerService("FeedService", feedHandler), grpcOptions),
	);
	server.addService(
		...adaptService(
			SearchService,
			wrapHandlerService("SearchService", searchHandler),
			grpcOptions,
		),
	);
	server.addService(
		...adaptService(UsersService, wrapHandlerService("UsersService", usersHandler), grpcOptions),
	);
	server.addService(
		...adaptService(AdminService, wrapHandlerService("AdminService", adminHandler), grpcOptions),
	);
	server.addService(
		...adaptService(
			NotificationsService,
			wrapHandlerService("NotificationsService", notificationsHandler),
			grpcOptions,
		),
	);
	server.addService(
		...adaptService(
			BookmarksService,
			wrapHandlerService("BookmarksService", bookmarksHandler),
			grpcOptions,
		),
	);

	return new Promise((resolve, reject) => {
		server.bindAsync(`0.0.0.0:${port}`, ServerCredentials.createInsecure(), (error, boundPort) => {
			if (error) {
				console.error("Failed to bind gRPC server:", error);
				reject(error);
				return;
			}
			console.log(`   gRPC server bound to port ${boundPort}`);
			resolve(server);
		});
	});
}
